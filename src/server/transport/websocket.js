import { WebSocket, WebSocketServer } from 'ws';
import { handleRequest } from './dispatch.js';
import { BACKEND_PORT } from '../../backend.js';

export const MAX_MESSAGE_BYTES = 16 * 1024 * 1024;

export async function listenWebSocket({ commands, port = BACKEND_PORT, onError = error => console.error(error) }) {
  const server = new WebSocketServer({
    host: '127.0.0.1', port, maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: false,
  });
  let accepting = true;
  let closed;

  function send(socket, response) {
    if (socket.readyState !== WebSocket.OPEN) return;
    let text = JSON.stringify(response);
    if (Buffer.byteLength(text) > MAX_MESSAGE_BYTES) {
      text = JSON.stringify({ id: response.id, ok: false, result: null, error: {
        code: 'RESPONSE_TOO_LARGE', message: 'Response exceeded 16 MiB',
      } });
    }
    socket.send(text, error => { if (error) onError(error); });
  }

  server.on('connection', socket => {
    socket.on('error', onError);
    socket.on('message', async (data, binary) => {
      if (binary) {
        socket.close(1003, 'Only text JSON messages are supported');
        return;
      }
      let request;
      try {
        request = JSON.parse(data.toString());
      } catch {
        send(socket, { id: null, ok: false, result: null, error: {
          code: 'INVALID_JSON', message: 'Message must contain valid JSON',
        } });
        return;
      }
      try {
        if (!accepting) {
          send(socket, { id: request?.id ?? null, ok: false, result: null, error: {
            code: 'SERVER_STOPPING', message: 'Backend is shutting down',
          } });
          return;
        }
        const onProgress = request?.progress === true
          ? progress => send(socket, { id: request.id, type: 'progress', progress })
          : undefined;
        const response = await handleRequest(request, commands, onProgress);
        send(socket, response);
      } catch (error) {
        onError(error);
        send(socket, { id: typeof request?.id === 'string' ? request.id : null, ok: false, result: null, error: {
          code: 'INTERNAL_ERROR', message: 'Failed to process request',
        } });
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('listening', () => {
      server.off('error', reject);
      resolve();
    });
  });
  server.on('error', onError);

  function stopAccepting() {
    accepting = false;
  }

  return {
    address: server.address(),
    stopAccepting,
    async close() {
      stopAccepting();
      closed ??= new Promise(resolve => server.close(resolve));
      for (const socket of server.clients) socket.terminate();
      await closed;
    },
  };
}
