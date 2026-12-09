import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import * as sessions from './sessions/manager.js';
import { DEFAULT_PORT, listenWebSocket } from './transport/websocket.js';
import { log } from './log.js';
import { exec } from './exec/index.js';

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

async function main() {
  const { values } = parseArgs({ options: {
    port: { type: 'string', default: String(DEFAULT_PORT) }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log('Usage: node src/server/main.js [--port 48484]\nListens only on 127.0.0.1; no authentication.');
    return;
  }
  const port = Number(values.port);
  if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--port must be an integer between 1 and 65535');
  }
  const server = await startServer({ port });
  process.on('SIGINT', () => server.shutdown('SIGINT'));
  process.on('SIGTERM', () => server.shutdown('SIGTERM'));
  process.on('SIGHUP', () => server.shutdown('SIGHUP'));
  log('server', `MEU server listening on ws://${server.address.address}:${server.address.port}`);
}

export async function startServer({ port = DEFAULT_PORT } = {}) {
  const commands = new Map([
    ['server.info', () => ({ name: 'meu', version, protocolVersion: 1 })],
    ['server.stop', () => shutdown('server.stop')],
    ['session.connect', sessions.connect],
    ['session.list', sessions.listSessions],
    ['session.close', sessions.close],
    ['exec', exec],
    ['execCommand', ({ sessionId, command }) => sessions.run(sessionId, session => session.sdkScript.exports.execCommand(command))],
  ]);
  let transport;
  let stopping;
  let shuttingDown;

  try {
    transport = await listenWebSocket({ port, commands });
    return { address: transport.address, stop, shutdown };
  } catch (error) {
    try { await stop('startup-failed'); }
    catch (cleanupError) { throw new AggregateError([error, cleanupError], 'MEU server startup and cleanup failed'); }
    throw error;
  }

  // Signals and the stop command share the same deadline and error handling.
  function shutdown(reason) {
    if (shuttingDown) return shuttingDown;
    const deadline = setTimeout(() => {
      log('server', 'shutdown timed out after 15s; cleanup may be incomplete');
      process.exit(1);
    }, 15000);
    deadline.unref();
    shuttingDown = stop(reason).catch(error => {
      console.error(error);
      process.exitCode = 1;
    }).finally(() => clearTimeout(deadline));
    return shuttingDown;
  }

  function stop(reason = 'requested') {
    stopping ??= (async () => {
      log('server', `shutdown started reason=${reason}`);
      const errors = [];
      transport?.stopAccepting();
      if (transport) log('server', 'stopped accepting requests; listener retained until cleanup finishes');
      try { await sessions.shutdown(); } catch (error) {
        errors.push(error);
        log('server', `session cleanup failed: ${error.message}`);
      }
      try {
        await transport?.close();
        log('server', transport ? 'WebSocket closed' : 'WebSocket close skipped: listener not started');
      } catch (error) {
        errors.push(error);
        log('server', `WebSocket close failed: ${error.message}`);
      }
      if (errors.length) {
        log('server', 'shutdown failed; cleanup may be incomplete');
        throw new AggregateError(errors, 'MEU server cleanup failed');
      }
      log('server', 'shutdown completed');
    })();
    return stopping;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
