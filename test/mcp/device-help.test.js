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

test('MCP points to the offline CLI guides without registering a help tool', async () => {
  const { stdout } = await cli('help', 'device');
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
  assert.match(connect.description, /meu help device/);
  assert.match(connect.description, /ADB or Xcode/);
  assert.match(connect.description, /automatically selects/);
  assert.ok(connectHelp.includes(connect.inputSchema.properties.device.description));
  assert.doesNotMatch(connect.description, /meu integrate --help/);
  assert.ok(!tools.result.tools.some(tool => tool.name === 'help'));
  const properties = name => tools.result.tools.find(tool => tool.name === name).inputSchema.properties;
  assert.match(properties('drive.click').target.description, /meu help target/);
  assert.match(properties('inspect.ui.tree').target.description, /meu help target/);
  assert.match(properties('exec').script.description, /meu help js/);
  assert.match((await cli('help', 'target')).stdout, /meu drive click --target/);
  assert.match((await cli('help', 'js')).stdout, /Local declaration files/);
  const init = await handleMessage(JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'initialize' }));
  assert.match(init.result.instructions, /meu integrate --help".\n\nTypical workflow/);
  assert.match(init.result.instructions, /meu help device/);
  assert.equal((await call('help', {})).error.message, 'Unknown tool: help');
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
  assert.match(result.structuredContent.message, /^Device offline.\n.*meu help device/);
});
