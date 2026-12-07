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

/**
 * @param {{action: 'ui'|'log'|'method'|'current'|'stop', tags?: string[], watchId?: string, definition?: object,
 *   stack?: number, filterJs?: string, enterJs?: string, leaveJs?: string}} command
 * @returns {Promise<boolean|object>} ui 返回即时结果， log 和 method 返回 { watchId }，current 和 stop 返回 SDK 快照 { ok, data, error }。
 */
export async function execInspect(command) {
  if (command.action === 'ui') return execInspectUi(command);
  if (command.action === 'log' || command.action === 'method') {
    const watchId = prefix + '-' + ++sequence;
    const watcher = command.action === 'log'
      ? await globalThis.inspect.log.watch(command.tags)
      : await watchMethod(command, watchId);
    watchers.set(watchId, watcher);
    return { watchId };
  }
  if (command.action !== 'current' && command.action !== 'stop') {
    throw new Error('Unknown inspect action: ' + command.action);
  }
  const watcher = watchers.get(command.watchId);
  if (!watcher) throw new Error('Unknown watch ID: ' + command.watchId);
  if (command.action === 'current') return watcher.current();
  const snapshot = await watcher.stop();
  watchers.delete(command.watchId);
  return snapshot;
}
