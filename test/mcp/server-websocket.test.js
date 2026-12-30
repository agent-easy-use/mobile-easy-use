import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { WebSocket, WebSocketServer } from 'ws';
import { request } from '../../src/client/request.js';
import { loadSessions, loadServer } from './helpers/server-modules.js';
import { BACKEND_PORT, PROTOCOL_VERSION } from '../../src/backend.js';
import { MAX_MESSAGE_BYTES, listenWebSocket } from '../../src/server/transport/websocket.js';

function deferred() {
  let resolve;
  const promise = new Promise(ready => { resolve = ready; });
  return { promise, resolve };
}

async function client(port) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}`);
  const messages = [];
  const waiting = [];
  socket.on('message', data => {
    const message = JSON.parse(data.toString());
    if (waiting.length) waiting.shift()(message);
    else messages.push(message);
  });
  await once(socket, 'open');
  return {
    socket,
    send(request) {
      const envelope = request && !Array.isArray(request) ? { protocolVersion: PROTOCOL_VERSION, ...request } : request;
      socket.send(JSON.stringify(envelope));
    },
    next() {
      if (messages.length) return Promise.resolve(messages.shift());
      return new Promise(resolve => waiting.push(resolve));
    },
  };
}

test('server validates the envelope, exposes registered methods and strips error stacks', async context => {
  const sessions = await loadSessions(() => { throw new Error('unexpected connection'); });
  const { startServer } = await loadServer(sessions);
  const server = await startServer({ port: 0 });
  context.after(() => server.stop());
  const peer = await client(server.address.port);
  const dispatch = request => { peer.send(request); return peer.next(); };
  const info = await dispatch({ id: 'info', method: 'server.info' });
  assert.equal(info.ok, true);
  assert.equal(info.result.name, 'meu');
  assert.equal(info.result.protocolVersion, PROTOCOL_VERSION);
  assert.equal(typeof info.result.version, 'string');
  assert.deepEqual(await dispatch({ id: 'list', method: 'session.list' }), {
    id: 'list', ok: true, result: [], error: null,
  });
  for (const input of [null, [], {}, { id: 1 }, { id: '' }, { id: ' ' }]) {
    const response = await dispatch(input);
    assert.equal(response.id, null);
    assert.equal(response.error.code, 'INVALID_REQUEST');
  }
  for (const input of [
    { id: 'bad' }, { id: 'bad', method: 1 },
    { id: 'bad', method: 'session.list', params: [] },
    { id: 'bad', method: 'session.list', params: null },
    { id: 'bad', method: 'session.close', params: { sessionId: 42 } },
  ]) {
    const response = await dispatch(input);
    assert.equal(response.id, 'bad');
    assert.equal(response.error.code, 'INVALID_REQUEST');
  }
  for (const method of ['run', 'session.run', 'constructor']) {
    assert.equal((await dispatch({ id: 'unknown', method })).error.code, 'METHOD_NOT_FOUND');
  }
  assert.deepEqual(await dispatch({ id: 'empty', method: 'session.close' }), {
    id: 'empty', ok: true, result: false, error: null,
  });
  assert.deepEqual(await dispatch({ id: 'close', method: 'session.close', params: { sessionId: 'missing' } }), {
    id: 'close', ok: true, result: false, error: null,
  });
});

test('WebSocket accepts unauthenticated local clients and recovers after invalid JSON', async context => {
  assert.equal(BACKEND_PORT, 48484);
  const transport = await listenWebSocket({ port: 0, commands: new Map([['test.list', () => []]]) });
  context.after(() => transport.close());
  assert.equal(transport.address.address, '127.0.0.1');
  const peer = await client(transport.address.port);
  peer.socket.send('{');
  assert.deepEqual(await peer.next(), {
    id: null, ok: false, result: null, error: { code: 'INVALID_JSON', message: 'Message must contain valid JSON' },
  });
  peer.send({ id: 'next', method: 'test.list' });
  assert.deepEqual(await peer.next(), { id: 'next', ok: true, result: [], error: null });
});

test('requests on one socket run independently and responses retain their IDs', async context => {
  const gate = deferred();
  const entered = deferred();
  const transport = await listenWebSocket({ port: 0, commands: new Map([['test.echo', async params => {
    if (params.value === 'slow') { entered.resolve(); await gate.promise; }
    return params.value;
  }]]) });
  context.after(() => transport.close());
  const peer = await client(transport.address.port);
  peer.send({ id: 'slow', method: 'test.echo', params: { value: 'slow' } });
  await entered.promise;
  peer.send({ id: 'fast', method: 'test.echo', params: { value: 'fast' } });
  assert.equal((await peer.next()).id, 'fast');
  gate.resolve();
  assert.equal((await peer.next()).id, 'slow');
});

test('clients share a session and disconnecting the creator does not cancel accepted connect', async context => {
  const gate = deferred();
  const entered = deferred();
  let opens = 0;
  let closes = 0;
  const sessions = await loadSessions(() => ({
    async open() { opens++; entered.resolve(); await gate.promise; },
    async check() {},
    async close() { closes++; },
  }));
  const { startServer } = await loadServer(sessions);
  const transport = await startServer({ port: 0 });
  context.after(() => transport.stop());
  const first = await client(transport.address.port);
  const second = await client(transport.address.port);
  const params = { platform: 'android', deviceId: 'device-1', appId: 'app' };
  first.send({ id: 'first-connect', method: 'session.connect', params });
  await entered.promise;
  const disconnected = once(first.socket, 'close');
  first.socket.close();
  await disconnected;
  assert.equal(closes, 0);
  second.send({ id: 'join', method: 'session.connect', params });
  gate.resolve();
  const joined = await second.next();
  assert.equal(joined.ok, true);
  assert.equal(joined.result.reused, true);
  assert.equal(opens, 1);
  second.send({ id: 'list', method: 'session.list' });
  const listed = await second.next();
  assert.equal(listed.result.length, 1);
  assert.equal(listed.result[0].sessionId, joined.result.sessionId);
  second.send({ id: 'close', method: 'session.close' });
  assert.equal((await second.next()).result, true);
  assert.equal(closes, 1);
});

test('binary and oversized messages close their sockets without dispatching', async context => {
  let calls = 0;
  const errors = [];
  const transport = await listenWebSocket({
    port: 0, commands: new Map([['test.count', () => { calls++; }]]), onError: error => errors.push(error),
  });
  context.after(() => transport.close());
  const binary = await client(transport.address.port);
  const binaryClosed = once(binary.socket, 'close');
  binary.socket.send(Buffer.from(JSON.stringify({ id: 'binary', method: 'test.count' })));
  assert.equal((await binaryClosed)[0], 1003);
  const large = await client(transport.address.port);
  const largeClosed = once(large.socket, 'close');
  large.socket.send('x'.repeat(MAX_MESSAGE_BYTES + 1));
  assert.equal((await largeClosed)[0], 1009);
  assert.equal(calls, 0);
  assert.equal(errors.length, 1);
});

test('serialization failure and oversized responses have bounded error envelopes', async context => {
  const errors = [];
  const transport = await listenWebSocket({ port: 0, onError: error => errors.push(error), commands: new Map([
    ['test.invalid', () => ({ toJSON() { throw new Error('private diagnostic'); } })],
    ['test.large', () => 'x'.repeat(MAX_MESSAGE_BYTES)],
  ]) });
  context.after(() => transport.close());
  const peer = await client(transport.address.port);
  peer.send({ id: 'throw', method: 'test.invalid' });
  assert.deepEqual(await peer.next(), {
    id: 'throw', ok: false, result: null, error: { code: 'INTERNAL_ERROR', message: 'Failed to process request' },
  });
  peer.send({ id: 'large', method: 'test.large' });
  const response = await peer.next();
  assert.equal(response.id, 'large');
  assert.equal(response.error.code, 'RESPONSE_TOO_LARGE');
  assert.equal(errors[0].message, 'private diagnostic');
});

test('occupied port fails startup instead of switching ports and releases the manager', async context => {
  const transport = await listenWebSocket({ port: 0, commands: new Map() });
  context.after(() => transport.close());
  const cleanup = [];
  const { startServer } = await loadServer({ shutdown: async () => { cleanup.push('sessions'); } });
  await assert.rejects(startServer({ port: transport.address.port }), { code: 'EADDRINUSE' });
  assert.deepEqual(cleanup, ['sessions']);
});

test('stop closes the request connection after cleanup and retains the listener during cleanup', async context => {
  const gate = deferred();
  const cleaning = deferred();
  let cleanups = 0;
  const { startServer } = await loadServer({
    async shutdown() { cleanups++; cleaning.resolve(); await gate.promise; },
  });
  const server = await startServer({ port: 0 });
  context.after(async () => { gate.resolve(); await server.stop(); });
  const peer = await client(server.address.port);
  const closed = once(peer.socket, 'close');
  const replies = [];
  peer.socket.on('message', data => replies.push(data));
  peer.send({ id: 'stop', method: 'server.stop' });
  await cleaning.promise;
  const during = await client(server.address.port);
  const duringClosed = once(during.socket, 'close');
  during.send({ id: 'during', method: 'session.list' });
  assert.equal((await during.next()).error.code, 'SERVER_STOPPING');
  gate.resolve();
  await Promise.all([closed, duringClosed]);
  assert.equal(replies.length, 0);
  assert.equal(cleanups, 1);
});

test('shutdown blocks new requests, closes clients and releases resources even after cleanup failure', async context => {
  const logs = [];
  context.mock.method(console, 'error', line => logs.push(line));
  const gate = deferred();
  const cleanup = [];
  let requests = 0;
  const { startServer } = await loadServer({
    listSessions() { requests++; return []; },
    async shutdown() { cleanup.push('sessions'); await gate.promise; throw new Error('cleanup failed'); },
  });
  const server = await startServer({ port: 0 });
  context.after(() => server.stop().catch(() => {}));
  const peer = await client(server.address.port);
  peer.send({ id: 'before', method: 'session.list' });
  await peer.next();
  const closed = once(peer.socket, 'close');
  const stopping = server.stop();
  const failed = assert.rejects(stopping, AggregateError);
  assert.equal(server.stop(), stopping);
  peer.send({ id: 'during', method: 'session.list' });
  await nextTurn();
  gate.resolve();
  await failed;
  await closed;
  assert.equal(requests, 1);
  assert.deepEqual(cleanup, ['sessions']);
  assert.equal(logs.some(line => line.includes('session cleanup failed: cleanup failed')), true);
});

test('SIGTERM closes the connected client and exits cleanly', { timeout: 20000 }, async context => {
  const reservation = await listenWebSocket({ port: 0, commands: new Map() });
  const port = reservation.address.port;
  await reservation.close();
  const child = spawn(process.execPath, ['test/mcp/helpers/server.js', String(port)], {
    cwd: new URL('../../', import.meta.url), stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exited = once(child, 'close');
  let output = '';
  let stdout = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  context.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  await new Promise((resolve, reject) => {
    child.stderr.on('data', chunk => {
      output += chunk;
      if (output.includes(`ws://127.0.0.1:${port}`)) resolve();
    });
    child.once('error', reject);
    child.once('exit', code => reject(new Error(`Server exited before ready (${code}): ${output}`)));
  });
  const peer = await client(port);
  peer.send({ id: 'info', method: 'server.info' });
  assert.equal((await peer.next()).result.protocolVersion, PROTOCOL_VERSION);
  peer.send({ id: 'sessions', method: 'session.list' });
  assert.deepEqual((await peer.next()).result, []);
  const closed = once(peer.socket, 'close');
  child.kill('SIGTERM');
  assert.deepEqual(await exited, [0, null]);
  await closed;
  assert.equal(stdout, '');
});

test('process rejects port and host overrides before starting the listener', async () => {
  for (const args of [['--port', '12345'], ['--host', '0.0.0.0']]) {
    const child = spawn(process.execPath, ['src/server/main.js', ...args], {
      cwd: new URL('../../', import.meta.url), stdio: ['ignore', 'ignore', 'pipe'],
    });
    let output = '';
    child.stderr.on('data', chunk => { output += chunk; });
    const [code] = await once(child, 'close');
    assert.equal(code, 1);
    assert.match(output, /Unknown option/);
  }
});

test('progress is delivered before the final response when requested', async context => {
  const transport = await listenWebSocket({ port: 0, commands: new Map([
    ['watch', (_params, { onProgress }) => {
      onProgress?.({ stage: 'app' });
      return Boolean(onProgress);
    }],
  ]) });
  context.after(() => transport.close());
  const events = [];
  const result = await request(transport.address.port, 'watch', {}, 1000, event => events.push(event));
  assert.equal(result.result, true);
  assert.deepEqual(events, [{ stage: 'app' }]);
  assert.equal((await request(transport.address.port, 'watch', {})).result, false);
});

test('client reports malformed responses, disconnects, timeouts and unavailable backend', async context => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(server, 'listening');
  context.after(() => { for (const socket of server.clients) socket.terminate(); server.close(); });
  const port = server.address().port;
  server.once('connection', socket => socket.once('message', () => socket.send('not json')));
  assert.equal((await request(port, 'session.list', {})).error.code, 'INVALID_RESPONSE');
  server.once('connection', socket => socket.once('message', () => socket.close()));
  assert.equal((await request(port, 'session.list', {})).error.code, 'CONNECTION_CLOSED');
  const timeout = await request(port, 'session.list', {}, 50);
  assert.equal(timeout.error.code, 'TIMEOUT');
  assert.match(timeout.error.message, /may still complete/);
  for (const socket of server.clients) socket.terminate();
  await new Promise(resolve => server.close(resolve));
  const refused = await request(port, 'session.list', {});
  assert.equal(refused.error.code, 'BACKEND_UNAVAILABLE');
});

test('protocol mismatches block business requests but allow status and manual shutdown', async t => {
  const calls = [];
  const commands = new Map(['session.connect', 'session.list', 'session.close', 'exec', 'execCommand',
    'server.info', 'server.stop'].map(method => [method, () => calls.push(method)]));
  const server = await listenWebSocket({ port: 0, commands });
  t.after(() => server.close());
  const peer = await client(server.address.port);
  t.after(() => peer.socket.terminate());
  for (const protocolVersion of [undefined, PROTOCOL_VERSION - 1, PROTOCOL_VERSION + 1]) {
    calls.length = 0;
    for (const method of commands.keys()) {
      peer.send({ id: method, method, protocolVersion });
      const response = await peer.next();
      if (method.startsWith('server.')) assert.equal(response.ok, true);
      else {
        assert.equal(response.error.code, 'INCOMPATIBLE_SERVER');
        assert.match(response.error.message, /meu server restart/);
      }
    }
    assert.deepEqual(calls, ['server.info', 'server.stop']);
  }
});
