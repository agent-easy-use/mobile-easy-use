import { start, stop, restart, status } from '../../client/lifecycle.js';

const actions = new Map([['start', start], ['stop', stop], ['restart', restart], ['status', status]]);
export const summary = 'Manage the local MEU backend.';
export const options = {};
export const allowPositionals = true;
const portHelp = 'Use --port <port> to select the server (default 48484).';
const allSessions = 'This closes every session on the selected port, including sessions opened by other clients.';

export const help = `Usage: meu server <status|start|stop|restart> [--port <port>]

Manage the local MEU server. To use an app, begin with meu session connect.
MEU starts the server automatically when needed.

  status    Check whether the server is running and see its version.
  start     Start the server in the background, or reuse the running server.
  stop      Shut down the server.
  restart   Restart the local MEU server.

Stop and restart close every session on the selected port, including sessions
opened by other clients. To close one session, use meu session close.

  meu server status
  meu server restart

${portHelp}`;

const details = {
  status: `Check the server without starting it. When it is running, read result.version.
If it is stopped, the query succeeds with ok: true and result.running: false.`,
  start: `Start the server in the background. You can close the terminal after startup.
If already running, the server is reused. Success returns result.running: true.`,
  stop: `Shut down the server. ${allSessions}
To close one session, use meu session close.
Success returns result.running: false, including when the server was already stopped.`,
  restart: `Restart the local MEU server.
${allSessions}
When result.running is true, reconnect your app with meu session connect.`,
};

export function helpFor(positionals) {
  if (positionals.length === 0) return help;
  const [action] = positionals;
  if (positionals.length !== 1 || !actions.has(action)) throw new Error(help);
  return `Usage: meu server ${action} [--port <port>]\n\n${details[action]}\n\n${portHelp}`;
}

export function params(_values, positionals) {
  if (positionals.length !== 1 || !actions.has(positionals[0])) throw new Error(help);
  return positionals[0];
}

export function run(port, action) {
  return actions.get(action)(port);
}
