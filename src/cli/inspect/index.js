import { parseTarget } from '../target.js';
import { buildCommand, actionFlags } from '../../client/commands/inspect.js';
import { help } from './help.js';
export { help, helpFor } from './help.js';

export const summary = 'Read UI state or watch logs, methods, and source lines.';
export const method = 'execCommand';
export const allowPositionals = true;
export const options = {
  ...Object.fromEntries(
    [...new Set([...actionFlags.values()].flat())].map((key) => [key, { type: 'string' }])
  ),
  target: { type: 'string', multiple: true },
  depth: { type: 'string' },
  space: { type: 'string' },
  'in-window': { type: 'boolean' },
  session: { type: 'string' },
  tag: { type: 'string', multiple: true },
};
export function params(values, positionals) {
  const [action, argument] = positionals;
  const input = { ...values, action };
  const takesArgument = ['ui', 'current', 'stop'].includes(action);
  if (positionals.length !== (takesArgument ? 2 : 1)) throw new Error(help);
  if (action === 'ui') input.operation = argument;
  else if (takesArgument) input.watchId = argument;
  if (values.target !== undefined) input.target = parseTarget(values.target, action, false);
  if (values['argument-types'] !== undefined) input['argument-types'] = JSON.parse(values['argument-types']);
  if (values['capture'] !== undefined) input['capture'] = JSON.parse(values['capture']);
  return buildCommand(input);
}

export function output(result, { command }) {
  const { action, operation } = command;
  if (action === 'ui' && typeof result === 'boolean') return { [operation]: result };
  if ((action === 'current' || action === 'stop') && result.error !== undefined) {
    // Preserve partial records and any source binding information.
    return { ...result, error: { code: 'CAPTURE_FAILED', message: result.error } };
  }
  return result;
}
