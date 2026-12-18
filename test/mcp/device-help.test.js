import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import test from 'node:test';
import { promisify } from 'node:util';
import { handleMessage } from '../../src/mcp/protocol.js';
import { listenWebSocket } from '../../src/server/transport/websocket.js';
import { testClient } from './helpers/client.js';

const exec = promisify(execFile);
const cli = (...args) => exec(process.execPath, ['src/cli/main.js', ...args]);
function call(name, args, client) {
  return handleMessage(JSON.stringify({
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args },
  }), client);
}

test('device setup is available offline through CLI and MCP', async () => {
  const { stdout } = await cli('help', 'device');
  const { result } = await call('help', { topic: 'device' });
  assert.equal(result.isError, false);
  assert.equal(result.structuredContent.guide, stdout.trim());
  assert.equal(result.content[0].text, stdout.trim());
  for (const command of ['adb devices -l', 'adb pair', 'adb connect', 'simctl list devices booted', 'devicectl list devices']) {
    assert.ok(stdout.includes(command));
  }
  assert.match((await cli('help')).stdout, /device/);
  assert.match((await cli('session', 'connect', '--help')).stdout, /meu help device/);
  const tools = await handleMessage(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }));
  assert.match(tools.result.tools.find(tool => tool.name === 'session.connect').description, /"topic":"device"/);
  assert.equal((await call('help', { topic: 'unknown' })).error.code, -32602);
});

test('device errors keep their code and suggest the correct help entry point', async t => {
  const server = await listenWebSocket({ port: 0, commands: new Map([
    ['session.connect', () => { throw Object.assign(new Error('Device offline.'), { code: 'DEVICE_UNAVAILABLE' }); }],
  ]) });
  t.after(() => server.close());
  const args = { platform: 'android', device: 'phone', app: 'example.app' };
  const port = server.address.port;
  const command = ['test/mcp/helpers/cli.js', String(port), 'session', 'connect',
    ...Object.entries(args).flatMap(([key, value]) => ['--' + key, value])];
  await assert.rejects(exec(process.execPath, command), failure => {
    const { error } = JSON.parse(failure.stdout);
    assert.equal(failure.code, 1);
    assert.equal(error.code, 'DEVICE_UNAVAILABLE');
    assert.match(error.message, /^Device offline.\n.*meu help device/);
    return true;
  });
  const { result } = await call('session.connect', args, testClient(port));
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.code, 'DEVICE_UNAVAILABLE');
  assert.match(result.structuredContent.message, /^Device offline.\n.*"topic":"device"/);
});
