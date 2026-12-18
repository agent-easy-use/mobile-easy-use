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
  const connectHelp = (await cli('session', 'connect', '--help')).stdout;
  const tools = await handleMessage(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }));
  const connect = tools.result.tools.find(tool => tool.name === 'session.connect');
  for (const [command, state] of [
    ['adb devices -l', 'device'],
    ['xcrun simctl list devices booted', 'Booted'],
    ['xcrun devicectl list devices', 'connected'],
  ]) {
    assert.ok(stdout.includes(command));
    assert.ok(stdout.includes(`"${state}"`));
    const check = new RegExp(`${command} +${state}$`, 'm');
    assert.match(connectHelp, check);
    assert.match(connect.description, check);
  }
  for (const step of ['USB debugging', 'adb pair', 'adb connect', 'simctl boot', 'Developer Mode']) {
    assert.ok(stdout.includes(step));
  }
  assert.match((await cli('help')).stdout, /device/);
  assert.match(connectHelp, /If your device is not listed, run "meu help device"/);
  assert.match(connect.description, /MULTIPLE_DEVICES.*"device"/);
  assert.match(connect.description, /Android serial in the first column/);
  assert.match(connect.description, /hardware UDID/);
  assert.match(connect.description, /If no device is available, call help with .*"topic":"device"/);
  assert.match(connect.description, /ADB or Xcode/);
  assert.match(connect.description, /automatically selects/);
  assert.ok(connectHelp.includes(connect.inputSchema.properties.device.description));
  const help = tools.result.tools.find(tool => tool.name === 'help');
  assert.match(help.inputSchema.properties.topic.description, /"device".*verify/);
  const init = await handleMessage(JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'initialize' }));
  assert.match(init.result.instructions, /If no device is available, call help with .*"topic":"device"/);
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
