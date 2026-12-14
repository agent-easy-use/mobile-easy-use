import { input as inputHelp } from '../../help/drive.js';
import { requestWithServer } from '../../client/lifecycle.js';
import { parseTarget } from '../target.js';
import { buildCommand, actionFlags } from '../../client/commands/drive.js';

export const summary = 'Click, type, scroll, or wait for a control.';
export const allowPositionals = true;
export const options = Object.fromEntries(
  ['session', ...new Set([...actionFlags.values()].flat())].map((key) => [key, { type: 'string' }])
);
options.target = { type: 'string', multiple: true };
export const help = `Usage: meu drive <action> --target <identifier|path-array|screen-point> [--session <id>]
  click
  long-press
  input   --text <text>  ${inputHelp.summary} ${inputHelp.text}
  scroll  --direction <up|down|left|right>
  wait    --state <exists|visible|hidden|focused|enabled> [--timeout-ms <ms>] [--interval-ms <ms>]
Wait requires an identifier or path. See meu help target for syntax and examples.`;

export function params(values, positionals) {
  const [action] = positionals;
  const input = { ...values, action };
  if (positionals.length !== 1) throw new Error(help);
  if (values.target !== undefined) input.target = parseTarget(values.target, action, action !== 'wait');
  return buildCommand(input);
}

export async function run(port, params) {
  const response = await requestWithServer(port, 'execCommand', params, params.command.timeoutMs);
  if (response.ok && response.result?.ok === false) {
    return { ...response, ok: false, error: response.result.error };
  }
  return response;
}
