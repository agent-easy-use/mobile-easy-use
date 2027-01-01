import { validateTarget } from './target.js';

const actionFlags = new Map([
  ['click', []],
  ['long-press', []],
  ['input', ['text']],
  ['scroll', ['direction']],
  ['wait', ['state', 'timeout-ms', 'interval-ms']],
]);

export function buildCommand({ action, ...values }) {
  const allowed = actionFlags.get(action);
  if (!allowed) throw new Error('Invalid drive arguments');
  for (const key of Object.keys(values)) {
    if (!['target', 'session', ...allowed].includes(key))
      throw new Error('Unexpected --' + key + ' for ' + action);
  }
  if (values.session !== undefined && !values.session.trim()) throw new Error('--session must not be empty');
  const target = validateTarget(values.target, action, action !== 'wait');
  const command = { name: 'drive', action, target };
  if (action === 'input') {
    if (values.text === undefined) throw new Error('--text is required');
    command.text = values.text;
  } else if (action === 'scroll') {
    if (!['up', 'down', 'left', 'right'].includes(values.direction))
      throw new Error('Expected --direction up|down|left|right');
    command.direction = values.direction;
  } else if (action === 'wait') {
    if (!['exists', 'visible', 'hidden', 'focused', 'enabled'].includes(values.state))
      throw new Error('Expected --state exists|visible|hidden|focused|enabled');
    command.state = values.state;
    for (const [flag, key] of [
      ['timeout-ms', 'timeoutMs'],
      ['interval-ms', 'intervalMs'],
    ]) {
      if (values[flag] === undefined) continue;
      const ms = Number(values[flag]);
      if (!Number.isSafeInteger(ms) || ms <= 0 || ms > 2 ** 31 - 1) throw new Error('Invalid --' + flag);
      command[key] = ms;
    }
  }
  return { sessionId: values.session, command, cwd: process.cwd() };
}

export { actionFlags };
