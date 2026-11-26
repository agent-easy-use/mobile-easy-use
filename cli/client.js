import { randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';

export function request(port, method, params, timeoutMs = 30000) {
  const id = randomUUID();
  return new Promise(resolve => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`, { maxPayload: 16 * 1024 * 1024 });
    let settled = false;
    const timer = setTimeout(() => fail('TIMEOUT', 'Timed out waiting for backend; the operation may still complete. No retry was made.'), timeoutMs);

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

    socket.on('open', () => socket.send(JSON.stringify({ id, method, params })));
    socket.on('message', data => {
      try {
        const response = JSON.parse(data.toString());
        if (response?.id !== id || typeof response.ok !== 'boolean') {
          throw new Error('Unexpected backend response');
        }
        finish(response);
      } catch (error) {
        fail('INVALID_RESPONSE', error.message);
      }
    });
    socket.on('error', error => fail('CONNECTION_ERROR', error.code === 'ECONNREFUSED'
      ? `Cannot connect to MEU backend on port ${port}; start it with npm run start:server.`
      : error.message));
    socket.on('close', () => fail('CONNECTION_CLOSED', 'Backend disconnected before responding; operation outcome is unknown.'));
  });
}
