import { stopHosts } from '../ios/xctest.js';
import { Session } from './session.js';
import { resolveDevice } from './devices.js';
import { validateTarget, sessionError } from './target.js';
import { log } from '../log.js';

const sessions = new Map();
let stopping = false;
let shutdownPromise;

function targetKey(platform, deviceId, appId) {
  return JSON.stringify([platform, deviceId, appId]);
}

export async function connect(input, onProgress = () => {}) {
  requireRunning();
  validateTarget(input);
  // Without an explicit ID, always check for ambiguity even if a session exists.
  if (input.deviceId !== undefined) {
    const existing = sessions.get(targetKey(input.platform, input.deviceId, input.appId));
    if (existing) return finishConnect(existing, true, onProgress);
  }
  const device = await resolveDevice(input);
  requireRunning();
  const { platform, appId } = input;
  const deviceId = device.id;
  const target = Object.freeze({
    platform, appId, deviceId, simulator: Boolean(device.simulator),
    key: targetKey(platform, deviceId, appId),
  });
  // Another request may have reserved the canonical target during resolution.
  let record = sessions.get(target.key);
  const reused = Boolean(record);
  if (!record) {
    for (const existing of sessions.values()) {
      const other = existing.target;
      // iOS simulators share the host's fixed Runtime port.
      const sameDevice = other.platform === platform && other.deviceId === deviceId;
      if (sameDevice || (target.simulator && other.simulator)) {
        throw sessionError('TARGET_CONFLICT', `Close the session for ${other.appId} on ${other.deviceId} before connecting.`);
      }
    }
    const session = new Session(target);
    record = { target, promise: null, session: null };
    record.promise = Promise.resolve().then(() => openSession(record, session, onProgress));
    sessions.set(target.key, record);
  }
  return finishConnect(record, reused, onProgress);
}

async function finishConnect(record, reused, onProgress) {
  if (reused && !record.session) onProgress({ stage: 'connect', message: 'Waiting for the existing connection attempt to finish' });
  const session = record.session ?? await record.promise;
  requireRunning();
  if (session.state !== 'ready') {
    throw sessionError('SESSION_CLOSING', `Session ${session.id} is closing; finish close before reconnecting`);
  }
  onProgress({ stage: 'connect', message: reused ? 'Reusing the existing session' : 'Connected', done: true });
  return { ...session.describe(), reused };
}

// Pending records have no session ID until initialization or cleanup starts.
export function listSessions() {
  return [...sessions.values()].map(record => {
    if (record.session) return record.session.describe();
    const { platform, deviceId, appId } = record.target;
    return { platform, deviceId, appId, state: 'connecting' };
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
 * @throws {Error} 参数无效时 code 为 INVALID_REQUEST；未指定 ID 且有多条记录时为 SESSION_REQUIRED；
 *   唯一记录尚在初始化时为 SESSION_CONNECTING，正在执行操作时为 SESSION_BUSY；
 *   底层清理失败也会抛出错误，不转换为 false。
 * @example
 * await close({ sessionId: 's-k7m2' }); // true
 * await close({ sessionId: 's-k7m2' }); // false（已关闭）
 */
export async function close({ sessionId } = {}) {
  if (sessionId !== undefined && (typeof sessionId !== 'string' || !sessionId.trim())) {
    throw sessionError('INVALID_REQUEST', 'session.close requires a non-empty sessionId');
  }
  let record;
  if (sessionId === undefined) {
    if (sessions.size === 0) return false;
    if (sessions.size > 1) throw sessionError('SESSION_REQUIRED', 'Multiple sessions exist.');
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
    onProgress({ stage: 'connect', message: 'Connection failed. Releasing resources' });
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
  await stopHosts();
  const errors = results.filter(result => result.status === 'rejected').map(result => result.reason);
  if (errors.length) throw new AggregateError(errors, 'Failed to close MEU resources');
}

function requireRunning() {
  if (stopping) throw sessionError('SERVER_STOPPING', 'MEU session manager is shutting down');
}
