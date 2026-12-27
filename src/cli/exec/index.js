import { buildCommand } from '../../client/commands/exec.js';

export const summary = 'Run a JavaScript module from a file or inline source in the app.';
export const method = 'exec';
export const allowPositionals = true;
export const options = {
  args: { type: 'string' },
  session: { type: 'string' },
};
export const help = `Usage: meu exec <module-source | ./file.js[#export]> [--args <JSON>] [--session <id>]

Execute an ES module from a file or inline module source. Inline source must export a default function.
For files, ./file.js uses the default export and ./file.js#run selects the named export run.
Each execution reloads the entry module. Imported dependencies are cached within the session. Start a new session to load changes to imported modules.
Read the script return value in result, including false or null.
For guidance on writing JavaScript for MEU, run: meu help js`;

export function params(values, positionals) {
  if (positionals.length !== 1) throw new Error(help);
  return buildCommand({
    ...values,
    script: positionals[0],
    args: values.args === undefined ? undefined : JSON.parse(values.args),
  });
}

export function output(result) {
  return { result: result ?? null };
}
