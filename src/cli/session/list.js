import { list } from '../../help/session.js';
export { listSessions as run } from '../../client/commands/session.js';
export const options = {};
export const help = `Usage: meu session list

${list.summary} Read the sessions array.
${list.result}
With multiple ready sessions, pass the chosen sessionId as --session <id>.`;
export function params() { return {}; }

export function output(sessions) {
  return { sessions };
}
