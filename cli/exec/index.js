import { resolve } from 'node:path';

export const method = 'exec';
export const allowPositionals = true;
export const options = {
  code: { type: 'string' }, method: { type: 'string', default: 'main' },
  args: { type: 'string' }, session: { type: 'string' },
};
export const help = 'Usage: meu exec <file.js> | --code <source> [--method <export>] [--args <JSON>] [--session <id>]';

export function params(values, positionals) {
  if (positionals.length > 1 || (positionals.length === 1) === (values.code !== undefined)) {
    throw new Error('Provide exactly one file or --code');
  }
  if (!values.method.trim()) throw new Error('--method must not be empty');
  if (values.session !== undefined && !values.session.trim()) throw new Error('--session must not be empty');
  const input = positionals.length ? { filePath: resolve(positionals[0]) } : { source: values.code };
  return {
    ...input, cwd: process.cwd(), method: values.method,
    ...(values.session === undefined ? {} : { sessionId: values.session }),
    ...(values.args === undefined ? {} : { args: JSON.parse(values.args) }),
  };
}
