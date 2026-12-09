import { buildCommand } from '../../client/commands/exec.js';

export const method = 'exec';
export const allowPositionals = true;
export const options = {
  code: { type: 'string' },
  method: { type: 'string', default: 'main' },
  args: { type: 'string' },
  session: { type: 'string' },
};
export const help =
  'Usage: meu exec <file.js> | --code <source> [--method <export>] [--args <JSON>] [--session <id>]';

export function params(values, positionals) {
  if (positionals.length > 1) throw new Error(help);
  return buildCommand({
    ...values,
    file: positionals[0],
    args: values.args === undefined ? undefined : JSON.parse(values.args),
  });
}
