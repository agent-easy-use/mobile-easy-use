import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { create } from '../../sdk/common/test/index.js';
import * as sessions from '../../src/server/sessions/manager.js';

const execute = promisify(execFile);
const entry = fileURLToPath(new URL('../mcp/helpers/cli.js', import.meta.url));

export function runServerSuite({ platform, port, workspace, timeout, connect, filter, binaryFixture }) {
  const { describe, test, run } = create();
  async function cli(...args) {
    try {
      const { stdout } = await execute(process.execPath, [entry, String(port), ...args], { cwd: workspace, timeout });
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
      const hostPid = id => sessions.run(id, ({ fridaSession }) => fridaSession.pid);
      let pid;
      if (platform === 'ios') {
        pid = await hostPid(first.sessionId);
        assert.ok(Number.isSafeInteger(pid) && pid > 0, 'Expected a valid iOS app PID before reconnecting');
      }
      assert.deepEqual(await cli('session', 'close', '--session', first.sessionId), { closed: true });
      const next = await connect();
      if (platform === 'ios') assert.equal(await hostPid(next.sessionId), pid, 'Reconnecting restarted the iOS app');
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
