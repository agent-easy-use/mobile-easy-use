import { randomInt, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getDeviceManager } from 'frida';
import { sessionError } from './target.js';
import { log } from '../log.js';
import { IOSDebuggerHost } from '../ios/debugger/index.js';
import { IOSRunner } from '../ios/runner/index.js';
import { prepareAndroidApp } from '../android/app.js';
import { loadIOSRuntime } from '../ios/loader/index.js';
import { handleControllerRequest } from '../controller/index.js';

let deviceManager;

// Keep IDs reserved until server exit so a stale command cannot target a later session.
const issuedIds = new Set();
const idSpace = 36 ** 4;

function allocateSessionId() {
  if (issuedIds.size === idSpace) {
    throw sessionError('SESSION_ID_EXHAUSTED', 'No session IDs left. Restart the MEU server.');
  }
  let value = randomInt(idSpace);
  while (issuedIds.has(value)) value = (value + 1) % idSpace;
  issuedIds.add(value);
  return `s-${value.toString(36).padStart(4, '0')}`;
}

export async function closeDeviceManager() {
  if (!deviceManager) {
    log('server', 'DeviceManager close skipped: not created');
    return;
  }
  try {
    await deviceManager.close();
    log('server', 'DeviceManager closed');
  } catch (error) {
    log('server', `DeviceManager close failed: ${error.message}`);
    throw error;
  }
}

export class Session {
  constructor(target) {
    this.id = allocateSessionId();
    this.evidenceDirectory = join(tmpdir(), 'meu', randomUUID());
    this.activeCwd = null;
    this.progressRequest = null;
    this.target = target;
    deviceManager ??= getDeviceManager();
    this.device = null;
    this.fridaSession = null;
    this.sdkScript = null;
    this.resources = [];
    this.iosRunner = null;
    this.state = 'ready';
    this.busy = false;
    this.failure = null;
    this.cleanupError = null;
    this.cancelOperation = null;
    this.closePromise = null;
  }

  describe() {
    const { platform, deviceId, appId, endpoint } = this.target;
    return {
      sessionId: this.id, platform, deviceId, appId, endpoint,
      state: this.state, busy: this.busy,
      ...(this.failure ? { disconnected: this.failure.message } : {}),
      ...(this.cleanupError ? { cleanupError: this.cleanupError.message } : {}),
    };
  }

  /**
   * iOS 并行加载 App runtime/SDK 和启动 Runner；两边完成后绑定 App，再对外发布。
   * 由 manager 的初始化 Promise 调用一次；成功后 manager 才将本 Session 对外发布。
   * 失败时抛出错误，已获取的资源保存在实例上，由 manager 统一触发 close 清理。
   * @param {(session: Session) => void} onDisconnect 失联后通知 manager 安排清理，不等待回调完成。
   * @param {Function} onProgress 当前连接请求的阶段通知；App 与 Runner 并行上报。
   * @returns {Promise<void>} 初始化及目标校验成功后完成，不返回业务结果。
   */
  async open(onDisconnect, onProgress = () => {}) {
    log(`session:${this.id}`, `opening ${this.target.platform} ${this.target.deviceId} ${this.target.appId} endpoint=${this.target.address}`);
    const disconnected = reason => {
      // 主动关闭也会触发底层事件；忽略它们及重复失联通知，避免重复调度清理。
      if (this.state === 'closed' || this.state === 'closing') return;
      log(`session:${this.id}`, `disconnected: ${reason}`);
      this.invalidate(reason);
      onDisconnect(this);
    };
    if (this.target.platform === 'ios') {
      this.iosRunner = this.own(new IOSRunner(this.target, disconnected));
      // 等两条启动链都结束再交给 manager 清理，避免失败后另一条链继续创建资源。
      onProgress({ stage: 'runner', message: '正在准备 XCTest Runner' });
      const results = await Promise.allSettled([
        this.openApp(disconnected, onProgress).catch(error => {
          onProgress({ stage: 'app', message: '初始化失败', done: true });
          throw error;
        }),
        this.iosRunner.open().then(() => {
          onProgress({ stage: 'runner', message: 'Driver 已就绪', done: true });
        }, error => {
          onProgress({ stage: 'runner', message: '准备失败', done: true });
          throw error;
        }),
      ]);
      const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
      if (errors.length === 1) throw errors[0];
      if (errors.length > 1) throw new AggregateError(errors, errors.map(error => error.message).join('; '));
      if (this.failure) throw this.failure;
      onProgress({ stage: 'connect', message: '正在绑定 Runner 与 App' });
      await this.iosRunner.bind();
      const iosPid = results[0].value;
      this.iosDebugger = this.own(new IOSDebuggerHost(iosPid, this.iosRunner.destination));
    } else {
      await this.openApp(disconnected, onProgress);
    }
    // 初始化跨越多个 await，结束前确认期间没有失联或销毁执行环境。
    if (this.failure) throw this.failure;
    if (this.fridaSession.isDetached() || this.sdkScript.isDestroyed) {
      throw sessionError('SESSION_DISCONNECTED', 'Frida disconnected during initialization');
    }
    log(`session:${this.id}`, 'ready');
  }

  // App 分支：加载原生 runtime、连接 Frida、加载 SDK 并校验目标身份。
  async openApp(disconnected, onProgress = () => {}) {
    const { platform, address } = this.target;
    // address 是调用方已准备好的 Frida 地址；这里不创建 ADB/iproxy 转发。
    onProgress({ stage: 'app', message: platform === 'ios' ? '正在加载 runtime' : '正在检查 Android App' });
    const source = await readFile(new URL(`../../../sdk/dist/${platform}.js`, import.meta.url), 'utf8');
    const iosPid = platform === 'ios' ? await loadIOSRuntime(this.target) : null;
    if (platform === 'ios') {
      onProgress({ stage: 'app', message: 'runtime 已加载，正在连接 Frida' });
    }
    if (platform === 'android') await prepareAndroidApp(this.target, onProgress);
    this.device = await deviceManager.addRemoteDevice(address);
    this.fridaSession = await this.device.attach('Gadget');
    this.fridaSession.detached.connect(disconnected);
    onProgress({ stage: 'app', message: '正在加载 SDK 并校验身份' });
    this.sdkScript = await this.fridaSession.createScript(source, { name: `meu-${platform}-sdk` });
    // 忽略 SDK console 日志；宿主请求走 message，且在 load 前注册监听。
    this.sdkScript.logHandler = () => {};
    this.sdkScript.destroyed.connect(() => disconnected('SDK Script destroyed'));
    this.sdkScript.message.connect((message, data) => {
      void this.handleMessage(message, data).catch(error => log(`session:${this.id}`, `Host reply failed: ${error.message}`));
    });
    await this.sdkScript.load();
    // 端口可连接不代表连到了正确的 App，必须校验目标身份。
    const status = await this.sdkScript.exports.runtimeStatus();
    if (status?.available !== true || status.platform !== platform || status.appId !== this.target.appId) {
      throw sessionError('RUNTIME_MISMATCH', `Unexpected runtime: ${JSON.stringify(status)}`);
    }
    onProgress({ stage: 'app', message: 'SDK 已就绪', done: true });
    return iosPid;
  }

  invalidate(reason) {
    this.failure ??= sessionError('SESSION_DISCONNECTED', `Session ${this.id} disconnected: ${reason}`);
    this.state = 'closing';
    this.cancelOperation?.(this.failure);
  }

  /**
   * 在当前会话内执行一个宿主操作，由 manager.run(sessionId, operation) 选定会话后调用。
   * 同一会话一次只接受一个操作；忙碌时直接报 SESSION_BUSY，不排队。
   * 操作异常会向调用方传播并释放 busy，不因此自动关闭会话。
   * @template T
   * @param {(session: Session) => T | Promise<T>} operation 接收 Session 的宿主回调，不是设备端 JS 源码。
   * @param {{requestId: string, onProgress?: Function}} [context] 当前请求的进度订阅。
   * @returns {Promise<T>} 操作结果；失联或强制关闭时提前 reject，但不保证取消或回滚底层操作。
   * @example
   * await session.run(current => current.sdkScript.exports.runtimeStatus());
   */
  async run(operation, context) {
    if (this.state !== 'ready') {
      throw this.failure ?? sessionError('SESSION_NOT_READY', `Session ${this.id} is ${this.state}`);
    }
    if (this.busy) throw sessionError('SESSION_BUSY', `Session ${this.id} is executing an operation， try later！`);
    // 在让出执行权前占用会话，避免另一个请求同时开始操作。
    this.busy = true;
    this.progressRequest = context?.onProgress ? context : null;
    const disconnected = new Promise((_resolve, reject) => { this.cancelOperation = reject; });
    try {
      const execution = Promise.resolve().then(() => {
        // 回调在微任务中执行，期间可能已收到失联通知或关闭请求，需再次确认状态。
        if (this.failure) throw this.failure;
        if (this.state !== 'ready') throw sessionError('SESSION_CLOSED', `Session ${this.id} was closed`);
        return operation(this);
      });
      // invalidate/close 可主动结束等待，不必等一个失联后可能一直不返回的 RPC。
      return await Promise.race([execution, disconnected]);
    } finally {
      this.progressRequest = null;
      this.busy = false;
      this.cancelOperation = null;
    }
  }

  /**
   * 关闭当前会话并释放资源；manager 在成功后负责移除会话记录。
   * 普通关闭在操作执行中报 SESSION_BUSY；force 或已失联时允许直接清理。
   * 已关闭时直接完成，正在关闭时返回同一个 Promise，不重复释放资源。
   * @param {{force?: boolean}} options force 用于后台 shutdown，跳过 busy 检查。
   * @returns {Promise<void>} 资源释放完成后 resolve；清理失败则 reject，可再次 close 重试。
   */
  close({ force = false } = {}) {
    if (this.state === 'closed') return Promise.resolve();
    if (this.closePromise) return this.closePromise;
    if (this.busy && !force && !this.failure) {
      return Promise.reject(sessionError('SESSION_BUSY', `Session ${this.id} is executing an operation`));
    }
    // 先禁止新操作，并忽略清理过程中 unload/detach 产生的失联事件。
    this.state = 'closing';
    log(`session:${this.id}`, `closing force=${force}`);
    // 提前结束 run 的等待，不代表取消或回滚底层操作。
    this.cancelOperation?.(sessionError('SESSION_CLOSED', `Session ${this.id} was closed`));
    // 先保存共享 Promise，再异步开始清理，合并并发 close 调用。
    this.closePromise = Promise.resolve().then(() => this.releaseResources()).then(() => {
      this.state = 'closed';
      this.cleanupError = null;
      log(`session:${this.id}`, 'closed');
    }).catch(error => {
      // 保留 closing 状态和失败原因；清空任务引用，允许下次重试未释放的资源。
      this.cleanupError = error;
      this.closePromise = null;
      log(`session:${this.id}`, `close failed; resources retained for retry: ${error.message}`);
      throw error;
    });
    return this.closePromise;
  }

  own(resource) {
    if (this.state !== 'ready') throw sessionError('SESSION_CLOSING', 'Cannot acquire resources while closing');
    this.resources.push(resource);
    return resource;
  }

  /**
   * 将 SDK 进度转发给对应请求，并处理 SDK 发来的 Host 请求。
   * 分发文件、截图、Runner 和当前 iOS 会话的 debugger 请求。
   * 响应类型携带 requestId，供 SDK 匹配请求，避免有效请求因无人响应而一直等待。
   * data 是 Frida 单独传递的二进制数据，用于文件和截图，不放入 JSON 消息。
   * Host 回调不能重新获取 run 的操作锁，否则可能与等待此响应的 SDK 操作相互等待。
   */
  async handleMessage(message, data) {
    const event = message?.payload;
    if (message?.type !== 'send' || event?.source !== 'mobile-easy-use') return;
    if (event.channel === 'progress') {
      const request = this.progressRequest;
      if (request && request.requestId === event.requestId) request.onProgress(event.payload);
      return;
    }
    if (event.channel !== 'controller.request') return;
    const request = event.payload;
    let response;
    try {
      const responsePayload = await handleControllerRequest(this, request, data);
      response = { ok: true, responsePayload };
    } catch (error) {
      response = { ok: false, responsePayload: { error: { message: error.message } } };
    }
    this.sdkScript.post({
      type: `mobile-easy-use.controller.response.${request.requestId}`,
      payload: response,
    });
  }

  /**
   * 由 close 调用，实际释放本会话资源；不管理会话状态或 manager 中的记录。
   * 顺序：宿主资源按登记逆序关闭 → 卸载 SDK Script → detach → 移除 remote device。
   * 每一步都尝试执行，某一步失败不阻止后续清理；最终汇总为 CLEANUP_FAILED。
   * 成功释放后才移除引用，失败的资源保留，供下一次 close 重试。
   * 不关闭共享 DeviceManager，由 manager.shutdown 在所有会话清理后统一触发。
   * @returns {Promise<void>} 全部清理成功后完成，否则抛出包含各项失败原因的错误。
   */
  async releaseResources() {
    const errors = [];
    const attempt = async (resource, action) => {
      try {
        const released = await action();
        log(`session:${this.id}`, `${resource}: ${released === false ? 'skipped (not acquired or already released)' : 'released'}`);
      } catch (error) {
        errors.push(error);
        log(`session:${this.id}`, `${resource}: release failed: ${error.message}`);
      }
    };
    // 遍历快照，避免删除已释放资源时影响遍历；失败项仍留在 resources 中。
    for (const resource of [...this.resources].reverse()) {
      await attempt(`host resource ${resource.name ?? resource.constructor.name}`, async () => {
        await resource.close();
        this.resources.splice(this.resources.indexOf(resource), 1);
      });
    }
    await attempt('SDK Script', async () => {
      const script = this.sdkScript;
      if (script && !script.isDestroyed) {
        await script.unload();
        this.sdkScript = null;
        return;
      }
      this.sdkScript = null;
      return false;
    });
    await attempt('Frida session', async () => {
      if (this.fridaSession && !this.fridaSession.isDetached()) {
        await this.fridaSession.detach();
        this.fridaSession = null;
        return;
      }
      this.fridaSession = null;
      return false;
    });
    await attempt('remote device', async () => {
      if (!this.device) return false;
      await deviceManager.removeRemoteDevice(this.target.address);
      this.device = null;
    });
    if (errors.length) {
      throw sessionError('CLEANUP_FAILED', errors.map(error => error.message).join('; '), {
        cause: new AggregateError(errors),
      });
    }
  }
}
