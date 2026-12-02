import { spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { request } from './client.js';

export async function requestWithServer(port, method, params) {
  const response = await request(port, method, params);
  if (response.error?.code !== 'BACKEND_UNAVAILABLE') return response;

  const logPath = join(tmpdir(), `meu-server-${port}.log`);
  let startupError;
  try {
    const log = openSync(logPath, 'a');
    try {
      const child = spawn(process.execPath, [fileURLToPath(new URL('../server/main.js', import.meta.url)), '--port', String(port)], {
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
      if (status.ok) return request(port, method, params);
      if (status.error?.code !== 'BACKEND_UNAVAILABLE') return status;
      await delay(100);
    }
    throw new Error('Backend did not start within 5 seconds');
  } catch (error) {
    return { ...response, error: { code: 'SERVER_START_FAILED', message: `${error.message}; log: ${logPath}` } };
  }
}
