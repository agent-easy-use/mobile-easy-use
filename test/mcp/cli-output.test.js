import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import test from 'node:test';
import { promisify } from 'node:util';
import { listenWebSocket } from '../../src/server/transport/websocket.js';

const execute = promisify(execFile);

test('CLI prints one command-specific JSON object and signals failures by exit code', async t => {
  let reply;
  const respond = () => {
    if (reply instanceof Error) throw reply;
    return reply;
  };
  const server = await listenWebSocket({ port: 0, commands: new Map([
    ['execCommand', respond], ['exec', respond], ['session.list', respond], ['session.close', respond],
  ]) });
  t.after(() => server.close());

  async function check(args, result, expected, code = 0) {
    reply = result;
    const command = ['src/cli/main.js', ...args, '--port', String(server.address.port)];
    const response = await execute(process.execPath, command, { timeout: 5000 }).catch(error => error);
    const label = args.join(' ');
    assert.equal(response.code ?? 0, code, label);
    assert.equal(response.stderr, '', label);
    assert.equal(response.stdout.trim().split('\n').length, 1, label);
    assert.deepEqual(JSON.parse(response.stdout), expected, label);
  }

  const target = ['--target', 'button'];
  await check(['session', 'list'], [], { sessions: [] });
  const ready = { sessionId: 's-k7m2', platform: 'android', deviceId: 'device', appId: 'app' };
  await check(['session', 'list'], [
    { state: 'connecting' },
    { ...ready, state: 'ready', busy: true, endpoint: { host: '127.0.0.1', port: 8484 } },
    { state: 'closing', sessionId: 's-a3f8' },
  ], { sessions: [ready] });
  await check(['session', 'close'], true, { closed: true });
  await check(['session', 'close'], false, { closed: false });
  await check(['drive', 'click', ...target], null, { ok: true });
  for (const state of ['visible', 'exists', 'hidden', 'enabled', 'focused']) {
    const value = state === 'visible';
    await check(['inspect', 'ui', state, ...target], value, { [state]: value });
  }
  const shot = { filePath: '/tmp/shot.jpg', width: 200, height: 300 };
  await check(['inspect', 'ui', 'screenshot'], shot, shot);
  await check(['inspect', 'log', '--tag', 'Login'], { watchId: 'w' }, { watchId: 'w' });
  await check(['inspect', 'current', 'w'], { data: [] }, { data: [] });
  const partial = { data: [{ capture: { count: 2 } }], location: { status: 'bound' } };
  for (const action of ['current', 'stop']) {
    await check(['inspect', action, 'w'], { ...partial, error: 'missing field' },
      { ...partial, error: { code: 'CAPTURE_FAILED', message: 'missing field' } }, 1);
  }
  const entry = { overrideId: 'o' };
  await check(['override', 'method', '--class', 'Cart', '--method', 'count', '--return', '0'], entry, entry);
  await check(['override', 'list'], [entry], { overrides: [entry] });
  await check(['override', 'remove', 'o'], entry, { ok: true });
  for (const result of [false, 0, '', null, [1], { error: 'script data' }]) {
    await check(['exec', 'export default () => 0'], result, { result });
  }
  const error = { code: 'VIEW_NOT_FOUND', message: 'Missing view' };
  await check(['drive', 'click', ...target], Object.assign(new Error(error.message), error), { error }, 1);
  await check(['--verion'], null, { error: { code: 'INVALID_ARGUMENT', message: 'Unknown command: --verion' } }, 1);
});
