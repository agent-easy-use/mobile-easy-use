export const options = { session: { type: 'string' } };

export const help = 'Usage: meu close [--session <sessionId>]\nWithout --session, closes the only session.';

export function params(values) {
  if (values.session === undefined) return {};
  if (!values.session.trim()) throw new Error('--session must not be empty');
  return { sessionId: values.session };
}
