import { spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { BACKEND_PORT, PROTOCOL_VERSION } from '../backend.js';
import { request as send } from './request.js';

const localTransport = {
  request: send.bind(null, BACKEND_PORT),
  serverArgs: [fileURLToPath(new URL('../server/main.js', import.meta.url))],
  logPath: join(tmpdir(), `meu-server-${BACKEND_PORT}.log`),
};

export function createClient({ request, serverArgs, logPath } = localTransport) {
  async function requestWithServer(method, params, timeoutMs, onProgress) {
    const response = await request(method, params, timeoutMs, onProgress);
    if (response.error?.code !== 'BACKEND_UNAVAILABLE') return response;
    const started = await start();
    return started.ok ? request(method, params, timeoutMs, onProgress) : started;
  }

  async function probe(timeoutMs) {
    const response = await request('server.info', {}, timeoutMs);
    if (response.error?.code === 'BACKEND_UNAVAILABLE') {
      return { ...response, ok: true, result: { running: false }, error: null };
    }
    if (response.error?.code === 'TIMEOUT') {
      return { ...response, error: { code: 'TIMEOUT', message: 'MEU server did not respond. Try meu server restart.' } };
    }
    if (!response.ok) return response;
    if (response.result?.name !== 'meu' || typeof response.result.version !== 'string') {
      return { ...response, ok: false, result: null, error: {
        code: 'BACKEND_CONFLICT', message: 'Another service is using the MEU server address.',
      } };
    }
    return { ...response, result: { ...response.result, running: true } };
  }

  async function status(timeoutMs) {
    const response = await probe(timeoutMs);
    if (response.ok && response.result.running && response.result.protocolVersion !== PROTOCOL_VERSION) {
      return { ...response, ok: false, result: null, error: {
        code: 'INCOMPATIBLE_SERVER', message: 'Incompatible MEU server. Run meu server restart.',
      } };
    }
    return response;
  }

  async function start() {
    const response = await status();
    if (!response.ok || response.result.running) return response;

    let startupError;
    try {
      const log = openSync(logPath, 'a');
      try {
        const child = spawn(process.execPath, serverArgs, {
          detached: true, stdio: ['ignore', log, log],
        });
        child.on('error', error => { startupError = error; });
        child.unref();
      } finally {
        closeSync(log);
      }
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        if (startupError) throw startupError;
        const current = await status(500);
        if (!current.ok || current.result.running) return current;
        await delay(100);
      }
      throw new Error('Backend did not start within 5 seconds');
    } catch (error) {
      return { ...response, ok: false, result: null, error: { code: 'SERVER_START_FAILED', message: `${error.message}; log: ${logPath}` } };
    }
  }

  async function stop() {
    // An older MEU server must still be stoppable during an upgrade.
    const current = await probe();
    if (!current.ok || !current.result.running) return current;
    const deadline = Date.now() + 20000;
    const response = await request('server.stop', {}, 20000);
    if (response.error?.code === 'BACKEND_UNAVAILABLE') {
      return { ...response, ok: true, result: { running: false }, error: null };
    }
    // Closing the backend also closes this request's connection. Confirm the port separately.
    if (!response.ok && !['CONNECTION_CLOSED', 'SERVER_STOPPING'].includes(response.error?.code)) return response;
    while (Date.now() < deadline) {
      const current = await status(500);
      if (current.ok && !current.result.running) return current;
      await delay(100);
    }
    return { ...response, ok: false, result: null, error: {
      code: 'SERVER_STOP_TIMEOUT', message: 'Backend has not stopped listening; restart was not attempted',
    } };
  }

  async function restart() {
    const stopped = await stop();
    return stopped.ok ? start() : stopped;
  }

  return { request, requestWithServer, status, start, stop, restart };
}
