export function buildCommand({ script, session, args, cwd = process.cwd() }) {
  if (typeof script !== 'string' || !script.trim()) throw new Error('Expected a module source or file reference');
  if (session !== undefined && !session.trim()) throw new Error('session must not be empty');
  return {
    script, cwd,
    ...(session === undefined ? {} : { sessionId: session }),
    ...(args === undefined ? {} : { args }),
  };
}
