import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import * as sessions from './sessions/manager.js';
import { DEFAULT_PORT, listenWebSocket } from './transport/websocket.js';
import { log } from './log.js';
import { exec } from './exec/index.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

async function main() {
  const { values } = parseArgs({ options: {
    port: { type: 'string', default: String(DEFAULT_PORT) }, help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log('Usage: node server/main.js [--port 48484]\nListens only on 127.0.0.1; no authentication.');
    return;
  }
  const port = Number(values.port);
  if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--port must be an integer between 1 and 65535');
  }
  const server = await startServer({ port });
  let shuttingDown = false;
  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    const deadline = setTimeout(() => {
      log('server', 'shutdown timed out after 15s; cleanup may be incomplete');
      process.exit(1);
    }, 15000);
    deadline.unref();
    void server.stop(signal).catch(error => {
      console.error(error);
      process.exitCode = 1;
    }).finally(() => clearTimeout(deadline));
  }
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGHUP', () => shutdown('SIGHUP'));
  log('server', `MEU server listening on ws://${server.address.address}:${server.address.port}`);
}

export async function startServer({ port = DEFAULT_PORT } = {}) {
  const commands = new Map([
    ['server.info', () => ({ name: 'meu', version, protocolVersion: 1 })],
    ['session.connect', sessions.connect],
    ['session.list', sessions.listSessions],
    ['session.close', sessions.close],
    ['exec', exec],
  ]);
  let transport;
  let stopping;

  try {
    transport = await listenWebSocket({ port, commands });
    return { address: transport.address, stop };
  } catch (error) {
    try { await stop('startup-failed'); }
    catch (cleanupError) { throw new AggregateError([error, cleanupError], 'MEU server startup and cleanup failed'); }
    throw error;
  }

  function stop(reason = 'requested') {
    stopping ??= (async () => {
      log('server', `shutdown started reason=${reason}`);
      const errors = [];
      transport?.stopAccepting();
      if (transport) log('server', 'stopped accepting connections and requests');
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
