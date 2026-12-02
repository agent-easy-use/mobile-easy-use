import { spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { request } from '../client.js';

export async function requestWithServer(port, method, params, timeoutMs) {
  const response = await request(port, method, params, timeoutMs);
  if (response.error?.code !== 'BACKEND_UNAVAILABLE') return response;
  const started = await start(port);
  return started.ok ? request(port, method, params, timeoutMs) : started;
}

export async function status(port, timeoutMs = 30000) {
  const response = await request(port, 'server.info', {}, timeoutMs);
  if (response.error?.code === 'BACKEND_UNAVAILABLE') {
    return { ...response, ok: true, result: { running: false, port }, error: null };
  }
  return response.ok ? { ...response, result: { ...response.result, running: true, port } } : response;
}

export async function start(port) {
  const response = await status(port);
  if (!response.ok || response.result.running) return response;

  const logPath = join(tmpdir(), `meu-server-${port}.log`);
  let startupError;
  try {
    const log = openSync(logPath, 'a');
    try {
      const child = spawn(process.execPath, [fileURLToPath(new URL('../../server/main.js', import.meta.url)), '--port', String(port)], {
        detached: true, stdio: ['ignore', log, log],
      });
      child.on('error', error => { startupError = error; });
      child.unref();
    } finally {
      closeSync(log);
    }
    console.error(`Starting MEU backend on port ${port}; log: ${logPath}`);
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (startupError) throw startupError;
      const status = await request(port, 'server.info', {}, 500);
      if (status.ok) return { ...status, result: { ...status.result, running: true, port } };
      if (status.error?.code !== 'BACKEND_UNAVAILABLE') return status;
      await delay(100);
    }
    throw new Error('Backend did not start within 5 seconds');
  } catch (error) {
    return { ...response, ok: false, result: null, error: { code: 'SERVER_START_FAILED', message: `${error.message}; log: ${logPath}` } };
  }
}

export async function stop(port) {
  const deadline = Date.now() + 20000;
  const response = await request(port, 'server.stop', {}, 20000);
  if (response.error?.code === 'BACKEND_UNAVAILABLE') {
    return { ...response, ok: true, result: { running: false, port }, error: null };
  }
  // Closing the backend also closes this request's connection. Confirm the port separately.
  if (!response.ok && !['CONNECTION_CLOSED', 'SERVER_STOPPING'].includes(response.error?.code)) return response;
  while (Date.now() < deadline) {
    const current = await status(port, 500);
    if (current.ok && !current.result.running) return current;
    await delay(100);
  }
  return { ...response, ok: false, result: null, error: {
    code: 'SERVER_STOP_TIMEOUT', message: 'Backend has not stopped listening; restart was not attempted',
  } };
}

export async function restart(port) {
  const stopped = await stop(port);
  return stopped.ok ? start(port) : stopped;
}
