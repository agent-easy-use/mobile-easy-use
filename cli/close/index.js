export const options = { session: { type: 'string' } };

export const help = 'Usage: meu close --session <sessionId>';

export function params(values) {
  if (!values.session?.trim()) throw new Error('--session is required');
  return { sessionId: values.session };
}
