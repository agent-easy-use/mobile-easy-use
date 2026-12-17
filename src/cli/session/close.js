import { close } from '../../help/session.js';
export const method = 'session.close';
export const options = { session: { type: 'string' } };

export const help = `Usage: meu session close [--session <id>]

${close.summary}
  --session   ${close.session}

Example: meu session close --session <id>
Read closed. ${close.result}`;

export function params(values) {
  if (values.session === undefined) return {};
  if (!values.session.trim()) throw new Error('--session must not be empty');
  return { sessionId: values.session };
}

export function output(closed) {
  return { closed };
}
