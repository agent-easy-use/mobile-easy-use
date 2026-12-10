import { buildCommand } from '../../client/commands/exec.js';

export const method = 'exec';
export const allowPositionals = true;
export const options = {
  args: { type: 'string' },
  session: { type: 'string' },
};
export const help =
  'Usage: meu exec <module-source | ./file.js[#export]> [--args <JSON>] [--session <id>]';

export function params(values, positionals) {
  if (positionals.length !== 1) throw new Error(help);
  return buildCommand({
    ...values,
    script: positionals[0],
    args: values.args === undefined ? undefined : JSON.parse(values.args),
  });
}
