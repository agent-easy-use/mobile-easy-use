import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { listenWebSocket } from '../../src/server/transport/websocket.js';
const execute = promisify(execFile);

test('CLI progress stays on stderr, final success/failure stays single JSON', async t => {
  let fail = false;
  const server = await listenWebSocket({ port: 0, commands: new Map([
    ['session.connect', async (params, { onProgress }) => {
      onProgress?.({ stage: 'runner', message: '正在准备 XCTest Runner' });
      if (fail) throw new Error('runner failed');
      return { ...params, sessionId: 's-test', reused: false, state: 'ready', busy: false };
    }],
  ]) });
  t.after(() => server.close());
  const args = ['src/cli/main.js', 'session', 'connect', '--platform', 'ios', '--device', 'test', '--app', 'test', '--endpoint', '127.0.0.1:8484', '--port', String(server.address.port)];
  const normal = await execute(process.execPath, args, { timeout: 3000 });
  assert.ok(normal.stderr.trim());
  const quiet = await execute(process.execPath, [...args, '--no-progress']);
  assert.equal(quiet.stderr, '');
  assert.deepEqual(JSON.parse(quiet.stdout), JSON.parse(normal.stdout));
  assert.deepEqual(JSON.parse(normal.stdout), { sessionId: 's-test', reused: false });
  fail = true;
  await assert.rejects(execute(process.execPath, args, { timeout: 3000 }), error => {
    assert.equal(error.code, 1);
    assert.equal(JSON.parse(error.stdout).error.message, 'runner failed');
    assert.ok(error.stderr.trim());
    return true;
  });
});
