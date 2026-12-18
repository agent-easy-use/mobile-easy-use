import { randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';
import { PROTOCOL_VERSION } from '../backend.js';

export function request(port, method, params, timeoutMs = 5000, onProgress) {
  const id = randomUUID();
  return new Promise(resolve => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`, { maxPayload: 16 * 1024 * 1024 });
    let settled = false;
    // A test file may execute many cases in one RPC. Passing null waits for its final report.
    const timer = timeoutMs === null ? undefined : setTimeout(() => fail('TIMEOUT', 'Timed out waiting for backend; the operation may still complete. No retry was made.'), timeoutMs);

    function finish(response) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.terminate();
      resolve(response);
    }

    function fail(code, message) {
      finish({ id, ok: false, result: null, error: { code, message } });
    }

    socket.on('open', () => socket.send(JSON.stringify({ id, protocolVersion: PROTOCOL_VERSION, method, params, ...(onProgress ? { progress: true } : {}) })));
    socket.on('message', data => {
      try {
        const response = JSON.parse(data.toString());
        if (response?.id === id && response.type === 'progress') {
          onProgress?.(response.progress);
          return;
        }
        if (response?.id !== id || typeof response.ok !== 'boolean') {
          throw new Error('Unexpected backend response');
        }
        finish(response);
      } catch (error) {
        fail('INVALID_RESPONSE', error.message);
      }
    });
    socket.on('unexpected-response', (_request, response) => {
      response.destroy();
      fail('BACKEND_CONFLICT', 'Another service is using the MEU server address.');
    });
    socket.on('error', error => fail(error.code === 'ECONNREFUSED' ? 'BACKEND_UNAVAILABLE' : 'CONNECTION_ERROR', error.message));
    socket.on('close', () => fail('CONNECTION_CLOSED', 'Backend disconnected before responding; operation outcome is unknown.'));
  });
}
