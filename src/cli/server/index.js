import { start, stop, restart, status } from '../../client/lifecycle.js';

const actions = new Map([['start', start], ['stop', stop], ['restart', restart], ['status', status]]);
export const summary = 'Manage the local MEU backend.';
export const options = {};
export const allowPositionals = true;
export const help = 'Usage: meu server <start|stop|restart|status> [--port <port>]';

export function params(_values, positionals) {
  if (positionals.length !== 1 || !actions.has(positionals[0])) throw new Error(help);
  return positionals[0];
}

export function run(port, action) {
  return actions.get(action)(port);
}
