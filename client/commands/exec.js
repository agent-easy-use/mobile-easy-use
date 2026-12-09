import { resolve } from 'node:path';

export function buildCommand({ file, code, session, method = 'main', args, cwd = process.cwd() }) {
  if ((file === undefined) === (code === undefined)) throw new Error('Provide exactly one file or code');
  if (!method.trim()) throw new Error('method must not be empty');
  if (session !== undefined && !session.trim()) throw new Error('session must not be empty');
  const input = file === undefined ? { source: code } : { filePath: resolve(cwd, file) };
  return {
    ...input,
    cwd,
    method,
    ...(session === undefined ? {} : { sessionId: session }),
    ...(args === undefined ? {} : { args }),
  };
}
