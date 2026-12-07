import { parseTarget } from '../target.js';
import { requestWithServer } from '../server/lifecycle.js';

const actionFlags = new Map([
  ['click', []], ['long-press', []], ['input', ['text']], ['scroll', ['direction']],
  ['wait', ['state', 'timeout-ms', 'interval-ms']],
]);

export const allowPositionals = true;
export const options = Object.fromEntries(
  ['session', ...new Set([...actionFlags.values()].flat())].map(key => [key, { type: 'string' }]),
);
options.target = { type: 'string', multiple: true };
export const help = `Usage: meu drive <action> --target <identifier|JSON-path|JSON-point> [--session <id>]
  click
  long-press
  input   --text <text>
  scroll  --direction <up|down|left|right>
  wait    --state <exists|visible|hidden|focused|enabled> [--timeout-ms <ms>] [--interval-ms <ms>]
Android identifiers use R.id.name. wait requires an identifier or path.`;

export function params(values, positionals) {
  const [action] = positionals;
  const allowed = actionFlags.get(action);
  if (!allowed || positionals.length !== 1) throw new Error(help);
  for (const key of Object.keys(values)) {
    if (!['target', 'port', 'session', ...allowed].includes(key)) throw new Error('Unexpected --' + key + ' for ' + action);
  }
  if (values.session !== undefined && !values.session.trim()) throw new Error('--session must not be empty');
  const target = parseTarget(values.target, action, action !== 'wait');
  const command = { name: 'drive', action, target };
  if (action === 'input') {
    if (values.text === undefined) throw new Error('--text is required');
    command.text = values.text;
  } else if (action === 'scroll') {
    if (!['up', 'down', 'left', 'right'].includes(values.direction)) throw new Error('Expected --direction up|down|left|right');
    command.direction = values.direction;
  } else if (action === 'wait') {
    if (!['exists', 'visible', 'hidden', 'focused', 'enabled'].includes(values.state)) throw new Error('Expected --state exists|visible|hidden|focused|enabled');
    command.state = values.state;
    for (const [flag, key] of [['timeout-ms', 'timeoutMs'], ['interval-ms', 'intervalMs']]) {
      if (values[flag] === undefined) continue;
      const ms = Number(values[flag]);
      if (!Number.isSafeInteger(ms) || ms <= 0 || ms > 2 ** 31 - 1) throw new Error('Invalid --' + flag);
      command[key] = ms;
    }
  }
  return { sessionId: values.session, command };
}

export async function run(port, params) {
  const response = await requestWithServer(port, 'execCommand', params);
  if (response.ok && response.result?.ok === false) {
    return { ...response, ok: false, error: response.result.error };
  }
  return response;
}
