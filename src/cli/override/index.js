import { help, helpFor } from './help.js';
import { buildCommand, methodFlags, fieldFlags, sourceFlags } from '../../client/commands/override.js';

export { help, helpFor };

export const summary = 'Temporarily change method results, field values, or source-line behavior.';
export const method = 'execCommand';
export const allowPositionals = true;
export const options = Object.fromEntries(
  ['session', 'class', ...methodFlags, ...fieldFlags, ...sourceFlags].map((key) => [key, { type: 'string' }])
);

export function params(values, positionals) {
  const [action, argument] = positionals;
  const input = { ...values, action };
  if (positionals.length !== (action === 'remove' ? 2 : 1)) throw new Error(helpFor([action]));
  if (action === 'remove') input.overrideId = argument;
  for (const key of ['argument-types', 'return', 'value', 'values']) {
    if (values[key] === undefined) continue;
    try {
      input[key] = JSON.parse(values[key]);
    } catch (error) {
      throw new Error('--' + key + ' requires valid JSON. ' + error.message);
    }
  }
  return buildCommand(input);
}

export function output(result, { command }) {
  if (command.action === 'list') return { overrides: result };
  if (command.action === 'remove') return { ok: true };
  return result;
}
