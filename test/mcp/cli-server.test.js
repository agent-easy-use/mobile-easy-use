import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { stop } from '../../src/client/lifecycle.js';

const exec = promisify(execFile);
const entry = fileURLToPath(new URL('../../src/cli/main.js', import.meta.url));

test('CLI auto-starts a detached server and restarts it across invocations', { timeout: 15000 }, async context => {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  context.after(() => stop(port));
  async function cli(...args) {
    const { stdout } = await exec(process.execPath, [entry, ...args, '--port', String(port)], { timeout: 10000 });
    return JSON.parse(stdout);
  }
  assert.equal((await cli('server', 'status')).running, false);
  assert.deepEqual(await cli('session', 'list'), { sessions: [] });
  assert.equal((await cli('server', 'status')).running, false);
  assert.deepEqual(await cli('session', 'close', '--session', 'missing'), { closed: false });
  assert.deepEqual(await cli('session', 'list'), { sessions: [] });

  const peer = new WebSocket(`ws://127.0.0.1:${port}`);
  context.after(() => peer.terminate());
  await once(peer, 'open');
  const closed = once(peer, 'close');
  assert.equal((await cli('server', 'restart')).running, true);
  await closed;
  assert.deepEqual(await cli('session', 'list'), { sessions: [] });
  assert.equal((await cli('server', 'stop')).running, false);
  assert.equal((await cli('server', 'status')).running, false);
});
