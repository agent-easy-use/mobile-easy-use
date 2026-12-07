import { execInspectUi } from './inspect-ui.js';
import { loadCallback } from './callback.js';

// Watch handles live in the loaded App SDK across CLI invocations.
const watchers = new Map();
const prefix = 'watch-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
let sequence = 0;

async function watchMethod(command, watchId) {
  const definition = { ...command.definition };
  const options = { stack: command.stack };
  if (command.filterJs !== undefined) definition.filter = await loadCallback(command.filterJs, watchId, 'filter-js');
  if (command.enterJs !== undefined) options.enter = await loadCallback(command.enterJs, watchId, 'enter-js');
  if (command.leaveJs !== undefined) options.leave = await loadCallback(command.leaveJs, watchId, 'leave-js');
  return globalThis.inspect.method.watch(definition, options);
}

async function watchCode(command, watchId) {
  const android = !!globalThis.Java;
  const definition = { ...command.definition };
  if (android ? !definition.className : definition.kind !== 'source') {
    throw new Error('Code location does not match the session platform');
  }
  if (command.condition !== undefined) {
    definition.condition = android ? await loadCallback(command.condition, watchId, 'condition') : command.condition;
  }
  let capture = command.capture;
  if (command.captureJs !== undefined) {
    if (!android || capture !== undefined) throw new Error('--capture-js requires Android and cannot be combined with --capture');
    const factory = await loadCallback(command.captureJs, watchId, 'capture-js');
    Java.performNow(() => { capture = factory(); });
    if (Object.prototype.toString.call(capture) !== '[object Object]' || typeof capture.then === 'function' ||
        !Object.values(capture).every(value => (typeof value === 'string' && value.trim()) ||
          Object.prototype.toString.call(value) === '[object Function]')) {
      throw new Error('--capture-js must return a mapping of variable names or synchronous functions');
    }
  }
  return globalThis.inspect.code.watch(definition, { capture, stack: command.stack });
}

function getWatcher(watchId) {
  const watcher = watchers.get(watchId);
  if (!watcher) throw new Error('Unknown watch ID: ' + watchId);
  return watcher;
}

/**
 * @param {{action: 'ui'|'log'|'method'|'code'|'current'|'stop', tags?: string[], watchId?: string, definition?: object,
 *   condition?: string, capture?: object, captureJs?: string, stack?: number, filterJs?: string, enterJs?: string, leaveJs?: string}} command
 * @returns {Promise<boolean|object>} ui 返回即时结果， log、method 和 code 返回 { watchId }，current 和 stop 返回 SDK 快照 { ok, data, error }。
 */
export async function execInspect(command) {
  switch (command.action) {
    case 'ui':
      return execInspectUi(command);
    case 'log': {
      const watchId = prefix + '-' + ++sequence;
      const watcher = await globalThis.inspect.log.watch(command.tags);
      watchers.set(watchId, watcher);
      return { watchId };
    }
    case 'method': {
      const watchId = prefix + '-' + ++sequence;
      const watcher = await watchMethod(command, watchId);
      watchers.set(watchId, watcher);
      return { watchId };
    }
    case 'code': {
      const watchId = prefix + '-' + ++sequence;
      const watcher = await watchCode(command, watchId);
      watchers.set(watchId, watcher);
      return { watchId };
    }
    case 'current':
      return getWatcher(command.watchId).current();
    case 'stop': {
      const watcher = getWatcher(command.watchId);
      const snapshot = await watcher.stop();
      if (watcher.status === 'removed') watchers.delete(command.watchId);
      return snapshot;
    }
    default:
      throw new Error('Unknown inspect action: ' + command.action);
  }
}
