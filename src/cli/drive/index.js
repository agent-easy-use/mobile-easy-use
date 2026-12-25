import { wait } from '../../help/drive.js';
import { parseTarget } from '../target.js';
import { buildCommand, actionFlags } from '../../client/commands/drive.js';
import { help, actionHelp } from './help.js';

export { help };
export const summary = 'Click, type, scroll, or wait for a control.';
export const allowPositionals = true;
export const options = Object.fromEntries(
  ['session', ...new Set([...actionFlags.values()].flat())].map((key) => [key, { type: 'string' }])
);
options.target = { type: 'string', multiple: true };

function readAction([action, ...extra]) {
  if (action === undefined) return;
  if (!actionFlags.has(action)) {
    throw new Error(`Unknown drive action "${action}". Available: ${[...actionFlags.keys()].join(', ')}.`);
  }
  if (extra.length) throw new Error(`Unexpected argument. See meu drive ${action} --help.`);
  return action;
}

export function helpFor(positionals) {
  const action = readAction(positionals);
  return action === undefined ? help : actionHelp(action);
}

export function params(values, positionals) {
  const action = readAction(positionals);
  if (action === undefined) throw new Error(help);
  if (values.target === undefined) throw new Error(`${action} requires --target. See meu help target for examples.`);
  const input = { ...values, action };
  input.target = parseTarget(values.target, action, action !== 'wait');
  return buildCommand(input);
}

export async function run(client, params) {
  const timeoutMs = params.command.action === 'wait'
    ? (params.command.timeoutMs ?? wait.defaultTimeoutMs) + 1000
    : undefined;
  return client.requestWithServer('execCommand', params, timeoutMs);
}

export function output() {
  return { ok: true };
}
