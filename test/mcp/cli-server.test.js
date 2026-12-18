import { createServer as createHttpServer } from 'node:http';
import { listenWebSocket } from '../../src/server/transport/websocket.js';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { testClient } from './helpers/client.js';

const exec = promisify(execFile);
const entry = fileURLToPath(new URL('./helpers/cli.js', import.meta.url));

test('CLI auto-starts a detached server and restarts it across invocations', { timeout: 15000 }, async context => {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  context.after(() => testClient(port).stop());
  async function cli(...args) {
    const { stdout } = await exec(process.execPath, [entry, String(port), ...args], { timeout: 10000 });
    return JSON.parse(stdout);
  }
  assert.deepEqual(await cli('server', 'status'), { running: false });
  assert.deepEqual(await cli('session', 'list'), { sessions: [] });
  assert.deepEqual(await cli('server', 'status'), { running: false });
  assert.deepEqual(await cli('session', 'close', '--session', 'missing'), { closed: false });
  assert.deepEqual(await cli('session', 'list'), { sessions: [] });

  const peer = new WebSocket(`ws://127.0.0.1:${port}`);
  context.after(() => peer.terminate());
  await once(peer, 'open');
  const closed = once(peer, 'close');
  const running = await cli('server', 'start');
  assert.deepEqual(running, { running: true, version: running.version });
  assert.equal(typeof running.version, 'string');
  assert.deepEqual(await cli('server', 'restart'), running);
  await closed;
  assert.deepEqual(await cli('session', 'list'), { sessions: [] });
  assert.equal((await cli('server', 'stop')).running, false);
  assert.deepEqual(await cli('server', 'status'), { running: false });
});

test('production CLI and MCP reject backend port overrides', async () => {
  await assert.rejects(exec(process.execPath, ['src/cli/main.js', 'session', 'list', '--port', '12345']), error => {
    assert.equal(JSON.parse(error.stdout).error.code, 'INVALID_ARGUMENT');
    return true;
  });
  await assert.rejects(exec(process.execPath, ['src/mcp/main.js', '--port', '12345'], { timeout: 3000 }), /Unknown option/);
});

test('restart leaves an unrelated service alone and reports incompatible MEU protocols', async t => {
  const methods = [];
  let name = 'other';
  const server = await listenWebSocket({ port: 0, commands: new Map([
    ['server.info', () => {
      methods.push('info');
      return { name, version: '1.0.0', protocolVersion: 0 };
    }],
    ['server.stop', () => methods.push('stop')],
  ]) });
  t.after(() => server.close());
  const client = testClient(server.address.port);
  assert.equal((await client.restart()).error.code, 'BACKEND_CONFLICT');
  assert.deepEqual(methods, ['info']);
  name = 'meu';
  assert.equal((await client.start()).error.code, 'INCOMPATIBLE_SERVER');
  assert.deepEqual(methods, ['info', 'info']);
});

test('a non-WebSocket service does not trigger a server launch', async t => {
  const server = createHttpServer((_request, response) => response.end('other'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const client = testClient(server.address().port);
  assert.equal((await client.start()).error.code, 'BACKEND_CONFLICT');
});
