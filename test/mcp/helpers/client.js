import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '../../../src/client/lifecycle.js';
import { request } from '../../../src/client/request.js';
import { BACKEND_PORT } from '../../../src/backend.js';

export function testClient(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535 || port === BACKEND_PORT) {
    throw new Error('Expected an isolated test port');
  }
  return createClient({
    request: request.bind(null, port),
    serverArgs: [fileURLToPath(new URL('./server.js', import.meta.url)), String(port)],
    logPath: join(tmpdir(), `meu-server-${port}.log`),
  });
}
