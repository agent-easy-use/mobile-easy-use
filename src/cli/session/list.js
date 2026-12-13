import { list } from '../../help/session.js';
export const method = 'session.list';
export const autoStart = false;
export const options = {};
export const help = `Usage: meu session list

${list.summary} Read the array in result.
${list.result}`;
export function params() { return {}; }
