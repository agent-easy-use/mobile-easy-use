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

function getWatcher(watchId) {
  const watcher = watchers.get(watchId);
  if (!watcher) throw new Error('Unknown watch ID: ' + watchId);
  return watcher;
}

/**
 * @param {{action: 'ui'|'log'|'method'|'current'|'stop', tags?: string[], watchId?: string, definition?: object,
 *   stack?: number, filterJs?: string, enterJs?: string, leaveJs?: string}} command
 * @returns {Promise<boolean|object>} ui 返回即时结果， log 和 method 返回 { watchId }，current 和 stop 返回 SDK 快照 { ok, data, error }。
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
