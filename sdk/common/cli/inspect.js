import { execInspectUi } from './inspect-ui.js';
import { getCallback } from './callback.js';

// Watch handles live in the loaded App SDK across CLI invocations.
const watchers = new Map();
const prefix = 'watch-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
let sequence = 0;

function watchMethod(command) {
  const definition = { ...command.definition };
  const options = { stack: command.stack };
  if (command.filterJs !== undefined) definition.filter = getCallback(command.filterJs, 'filter-js');
  if (command.enterJs !== undefined) options.enter = getCallback(command.enterJs, 'enter-js');
  if (command.leaveJs !== undefined) options.leave = getCallback(command.leaveJs, 'leave-js');
  return globalThis.inspect.method.watch(definition, options);
}

function watchSource(command) {
  const android = !!globalThis.Java;
  const definition = { ...command.definition };
  if (command.condition !== undefined) {
    definition.condition = android ? getCallback(command.condition, 'condition') : command.condition;
  }
  let capture = command.capture;
  if (command.captureJs !== undefined) {
    if (!android || capture !== undefined) throw new Error('--capture-js requires Android and cannot be combined with --capture');
    const factory = getCallback(command.captureJs, 'capture-js');
    Java.performNow(() => { capture = factory(); });
    if (Object.prototype.toString.call(capture) !== '[object Object]' || typeof capture.then === 'function' ||
        !Object.values(capture).every(value => (typeof value === 'string' && value.trim()) ||
          Object.prototype.toString.call(value) === '[object Function]')) {
      throw new Error('--capture-js must return a mapping of variable names or synchronous functions');
    }
  }
  return globalThis.inspect.source.watch(definition, { capture, stack: command.stack });
}

function getWatcher(watchId) {
  const watcher = watchers.get(watchId);
  if (!watcher) throw new Error('Unknown watch ID: ' + watchId);
  return watcher;
}

/**
 * @typedef {{path: string, method: string}} ModuleReference
 */

/**
 * @param {{action: 'ui'|'log'|'method'|'source'|'current'|'stop', tags?: string[], watchId?: string, definition?: object,
 *   condition?: string|ModuleReference, capture?: object, captureJs?: ModuleReference, stack?: number, filterJs?: ModuleReference, enterJs?: ModuleReference, leaveJs?: ModuleReference}} command
 * @returns {Promise<boolean|object>} ui 返回即时结果， log、method 和 source 返回 { watchId }，current 和 stop 返回 SDK 快照 { ok, data, error }。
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
      const watcher = await watchMethod(command);
      watchers.set(watchId, watcher);
      return { watchId };
    }
    case 'source': {
      const watchId = prefix + '-' + ++sequence;
      const watcher = await watchSource(command);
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
