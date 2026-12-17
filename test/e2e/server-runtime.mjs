import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { connect as connectSocket } from 'node:net';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { create } from '../../sdk/common/test/index.js';
import * as sessions from '../../src/server/sessions/manager.js';

const execute = promisify(execFile);
const entry = fileURLToPath(new URL('../../src/cli/main.js', import.meta.url));

async function waitForRunnerExit(pid, port) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const listening = await new Promise((resolve, reject) => {
      const socket = connectSocket({ host: '127.0.0.1', port });
      socket.setTimeout(1000, () => socket.destroy(new Error('Runner port probe timed out')));
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', error => error.code === 'ECONNREFUSED' ? resolve(false) : reject(error));
    });
    if (!listening) {
      try { process.kill(pid, 0); }
      catch (error) { if (error.code === 'ESRCH') return; throw error; }
    }
    await delay(100);
  }
  assert.fail(`Runner pid ${pid} or port ${port} still active after close`);
}

export function runServerSuite({ platform, port, workspace, timeout, connect, filter, binaryFixture }) {
  const { describe, test, run } = create();
  async function cli(...args) {
    try {
      const { stdout } = await execute(process.execPath, [entry, ...args, '--port', String(port)], { cwd: workspace, timeout });
      const response = JSON.parse(stdout);
      assert.equal(response.error, undefined, stdout);
      return response;
    } catch (error) {
      if (error.code !== 1 || !error.stdout) throw error;
      const failure = JSON.parse(error.stdout).error;
      throw Object.assign(new Error(failure.message), { code: failure.code });
    }
  }
  describe('server/runtime', () => {
    test('session reuse preserves runtime state and reconnect resets it', async () => {
      const first = await connect();
      const counter = 'export default function() { return globalThis.__meuReuseCount = (globalThis.__meuReuseCount ?? 0) + 1 }';
      const increment = async id => (await cli('exec', '--session', id, counter)).result;
      assert.equal(await increment(first.sessionId), 1);
      assert.equal((await connect()).sessionId, first.sessionId);
      assert.equal(await increment(first.sessionId), 2);
      const runner = platform === 'ios' && await sessions.run(first.sessionId, ({ iosRunner }) => ({
        pid: iosRunner.child.pid, port: Number(iosRunner.address.split(':').at(-1)),
      }));
      assert.deepEqual(await cli('session', 'close', '--session', first.sessionId), { closed: true });
      if (runner) await waitForRunnerExit(runner.pid, runner.port);
      const next = await connect();
      assert.notEqual(next.sessionId, first.sessionId);
      await assert.rejects(increment(first.sessionId), { code: 'SESSION_NOT_FOUND' });
      assert.equal(await increment(next.sessionId), 1);
    });

    test('CLI reloads changed files, recovers after errors and transfers binary data', async () => {
      const file = join(workspace, 'cli-roundtrip.js');
      const runFile = async () => (await cli('exec', './cli-roundtrip.js')).result;
      await writeFile(file, 'let count = 0; export default function() { return ++count }');
      assert.equal(await runFile(), 1);
      assert.equal(await runFile(), 1);
      await writeFile(file, 'export default function() { return "updated" }');
      assert.equal(await runFile(), 'updated');
      await assert.rejects(cli('exec', 'export default function() { throw new Error("roundtrip failure") }'), /roundtrip failure/);
      const { result: path } = await cli('exec', './' + binaryFixture);
      assert.deepEqual(await readFile(path), Buffer.from([0, 1, 128, 255]));
    });
  });
  return run(filter);
}
