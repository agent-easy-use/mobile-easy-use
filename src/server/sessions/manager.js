import { Session, closeDeviceManager } from './session.js';
import { normalizeTarget, sessionError } from './target.js';
import { log } from '../log.js';

const sessions = new Map();
let stopping = false;
let shutdownPromise;

/**
 * 建立或复用目标会话，返回 Promise；失败时 reject Error，不在此包装网络响应。
 * 同目标初始化中的请求共享 Promise；已有 ready 会话直接返回，不检查 busy 或探测健康状态。
 * @example
 * // 输入：
 * await connect({
 *   platform: 'android',
 *   deviceId: 'emulator-5556',
 *   appId: 'com.example.app',
 *   endpoint: { port: 28484 },
 * });
 * // 首次成功输出（sessionId 为动态生成的 UUID）：
 * // {
 * //   sessionId: 'd7eca38b-c2d3-42f9-a626-429d4492afba',
 * //   platform: 'android',
 * //   deviceId: 'emulator-5556',
 * //   appId: 'com.example.app',
 * //   endpoint: { host: '127.0.0.1', port: 28484 },
 * //   state: 'ready',
 * //   busy: false,
 * //   reused: false
 * // }
 * // 重复连接同一目标：sessionId 不变，reused 为 true；busy 反映已有会话当前是否正在执行操作。
 */
export async function connect(input, onProgress = () => {}) {
  requireRunning();
  const target = normalizeTarget(input);
  let record = sessions.get(target.key);
  const reused = Boolean(record);
  if (record) {
    if (record.target.address !== target.address) {
      throw sessionError('TARGET_CONFLICT', 'Target already has a session using a different endpoint');
    }
    if (!record.session) onProgress({ stage: 'connect', message: '等待已有的连接任务完成' });
  } else {
    for (const existing of sessions.values()) {
      if (existing.target.address === target.address) {
        throw sessionError('ENDPOINT_IN_USE', `Endpoint is reserved by ${existing.target.appId}`);
      }
    }
    const session = new Session(target);
    record = { target, promise: null, session: null };
    record.promise = Promise.resolve().then(() => openSession(record, session, onProgress));
    sessions.set(target.key, record);
  }
  const session = record.session ?? await record.promise;
  requireRunning();
  if (session.state !== 'ready') {
    throw sessionError('SESSION_CLOSING', `Session ${session.id} is closing; finish close before reconnecting`);
  }
  onProgress({ stage: 'connect', message: reused ? '已复用会话' : '连接完成', done: true });
  return { ...session.describe(), reused };
}

/**
 * 同步返回当前会话记录，不等待正在建立的连接；没有记录时返回 []。
 * connecting 记录仅包含目标信息；ready/closing 记录包含 sessionId 和 busy。
 * 失联或清理失败时，还会包含 disconnected 或 cleanupError；清理成功的记录不再返回。
 * @example
 * listSessions();
 * // 输出示例：
 * // [
 * //   {
 * //     platform: 'android', deviceId: 'emulator-5556', appId: 'com.example.a',
 * //     endpoint: { host: '127.0.0.1', port: 28484 }, state: 'connecting'
 * //   },
 * //   {
 * //     sessionId: 'd7eca38b-c2d3-42f9-a626-429d4492afba',
 * //     platform: 'android', deviceId: 'emulator-5556', appId: 'com.example.b',
 * //     endpoint: { host: '127.0.0.1', port: 28485 }, state: 'ready', busy: false
 * //   },
 * //   {
 * //     sessionId: 'c61d1e15-b2af-484e-b10a-761bc6739069',
 * //     platform: 'ios', deviceId: 'ios-device-id', appId: 'com.example.c',
 * //     endpoint: { host: '127.0.0.1', port: 28486 }, state: 'closing', busy: false,
 * //     cleanupError: 'LLDB detach failed'
 * //   }
 * // ]
 */
export function listSessions() {
  return [...sessions.values()].map(record => {
    if (record.session) return record.session.describe();
    const { platform, deviceId, appId, endpoint } = record.target;
    return { platform, deviceId, appId, endpoint, state: 'connecting' };
  });
}

export async function run(sessionId, operation, context) {
  requireRunning();
  const session = sessionId === undefined ? selectSession() : findRecord(sessionId)?.session;
  if (!session) throw sessionError('SESSION_NOT_FOUND', `Unknown session: ${sessionId}`);
  return session.run(operation, context);
}

/**
 * 关闭指定会话，资源释放成功后移除记录；不等待其他目标的初始化。
 * 会话不存在（包括已关闭）时返回 false；同一会话并发关闭共享清理任务。
 * 清理失败时保留记录，可再次调用 close 重试。
 * @param {{sessionId?: string}} input 省略 sessionId 时仅在恰好一条记录且初始化完成时关闭。
 * @returns {Promise<boolean>} 关闭成功为 true，会话不存在为 false。
 * @throws {Error} 参数无效时 code 为 INVALID_REQUEST；未指定 ID 且记录数不为一时为 SESSION_REQUIRED；
 *   唯一记录尚在初始化时为 SESSION_CONNECTING，正在执行操作时为 SESSION_BUSY；
 *   底层清理失败也会抛出错误，不转换为 false。
 * @example
 * await close({ sessionId: 'd7eca38b-c2d3-42f9-a626-429d4492afba' }); // true
 * await close({ sessionId: 'd7eca38b-c2d3-42f9-a626-429d4492afba' }); // false（已关闭）
 */
export async function close({ sessionId } = {}) {
  if (sessionId !== undefined && (typeof sessionId !== 'string' || !sessionId.trim())) {
    throw sessionError('INVALID_REQUEST', 'session.close requires a non-empty sessionId');
  }
  let record;
  if (sessionId === undefined) {
    if (sessions.size !== 1) {
      throw sessionError('SESSION_REQUIRED', sessions.size ? 'Multiple sessions exist.' : 'No sessions to close.');
    }
    record = sessions.values().next().value;
    if (!record.session) throw sessionError('SESSION_CONNECTING', 'Wait for connect before closing the session');
  } else {
    record = findRecord(sessionId);
  }
  if (!record) return false;
  await closeAndRemoveSession(record);
  return true;
}

export function shutdown() {
  stopping = true;
  shutdownPromise ??= shutdownResources();
  return shutdownPromise;
}

async function openSession(record, session, onProgress) {
  try {
    await session.open(() => {
      void record.promise.then(
        () => closeAndRemoveSession(record),
        () => undefined,
      ).catch(error => console.error(error));
    }, onProgress);
    record.session = session;
    return session;
  } catch (error) {
    onProgress({ stage: 'connect', message: '连接失败，正在释放资源' });
    log(`session:${session.id}`, `initialization failed: ${error.message}`);
    session.invalidate(error.message);
    record.session = session;
    try {
      await closeAndRemoveSession(record);
    } catch (cleanupError) {
      throw sessionError('CONNECT_FAILED', `${error.message}; cleanup failed: ${cleanupError.message}`, {
        cause: new AggregateError([error, cleanupError]),
      });
    }
    throw error;
  }
}

function findRecord(sessionId) {
  return [...sessions.values()].find(record => record.session?.id === sessionId);
}

function selectSession() {
  const available = [...sessions.values()].map(record => record.session).filter(session => session?.state === 'ready');
  if (available.length === 1) return available[0];
  throw sessionError('SESSION_REQUIRED', available.length === 0
    ? 'No ready session; connect first'
    : `Multiple ready sessions: ${available.map(session => session.id).join(', ')}`);
}

async function closeAndRemoveSession(record, options) {
  await record.session.close(options);
  if (sessions.get(record.target.key) === record) sessions.delete(record.target.key);
}

async function shutdownResources() {
  log('server', `session cleanup started count=${sessions.size}`);
  const results = await Promise.allSettled([...sessions.values()].map(async record => {
    await record.promise.catch(() => undefined);
    await closeAndRemoveSession(record, { force: true });
  }));
  const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
  try { await closeDeviceManager(); } catch (error) { errors.push(error); }
  if (errors.length) throw new AggregateError(errors, 'Failed to close MEU resources');
}

function requireRunning() {
  if (stopping) throw sessionError('SERVER_STOPPING', 'MEU session manager is shutting down');
}
