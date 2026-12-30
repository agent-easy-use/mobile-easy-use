import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { listenWebSocket } from '../../src/server/transport/websocket.js';

const invoke = promisify(execFile);
const cli = resolve('test/mcp/helpers/cli.js');

test('meu test discovers, connects, runs each file once, reports and closes', async t => {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), 'meu-tests-')));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(join(cwd, 'nested'));
  for (const file of ['nested/b.test.mjs', 'a.test.js', 'helper.js']) await writeFile(join(cwd, file), '');
  const calls = [];
  let outcome = 'passed';
  let closeFails = false;
  let reused = false;
  const server = await listenWebSocket({ port: 0, commands: new Map([
    ['session.connect', params => {
      assert.equal(params.deviceId, 'device1');
      calls.push('connect');
      return { sessionId: 'one', reused };
    }],
    ['exec', ({ script, sessionId }, { onProgress }) => {
      assert.equal(sessionId, 'one');
      calls.push(script);
      if (outcome === 'disconnect') throw Object.assign(new Error('detached'), { code: 'SESSION_DISCONNECTED' });
      if (outcome === 'invalid') return {};
      const errors = outcome === 'failed' ? [{ phase: 'afterEach', message: 'cleanup failed' }] : [];
      const row = { describe: 'Cart', test: 'opens', status: outcome, errors, durationMs: 1 };
      onProgress?.({ type: 'describe.start', describe: 'Cart', total: 1 });
      onProgress?.({ type: 'test.end', ...row });
      return { ok: outcome === 'passed', total: 1, passed: Number(!errors.length), failed: Number(!!errors.length), notRun: 0, tests: [row] };
    }],
    ['session.close', ({ sessionId }) => {
      assert.equal(sessionId, 'one');
      calls.push('close');
      if (closeFails) throw new Error('cleanup unavailable');
      return true;
    }],
  ]) });
  t.after(() => server.close());

  async function run(...args) {
    calls.length = 0;
    const command = [cli, String(server.address.port), 'test', '--platform', 'android', '--deviceid', 'device1', '--app', 'shop',
      ...args];
    const output = await invoke(process.execPath, command, { cwd }).catch(error => error);
    return { stdout: output.stdout.trim(), stderr: output.stderr, code: output.code ?? 0 };
  }

  const all = await run('--dir', '.');
  assert.equal(all.code, 0);
  assert.equal(all.stdout, '2 passed, 0 failed');
  assert.deepEqual(calls, ['connect', join(cwd, 'a.test.js#run'), join(cwd, 'nested/b.test.mjs#run'), 'close']);
  assert.match(all.stderr, /Cart \(1\)[\s\S]*✓ opens/);

  outcome = 'failed';
  const failed = await run('--dir', '.');
  assert.equal(failed.code, 1);
  assert.equal(failed.stdout, '0 passed, 2 failed');
  assert.match(failed.stderr, /afterEach: cleanup failed/);
  assert.equal(calls.at(-1), 'close');

  reused = true;
  for (const status of ['passed', 'failed']) {
    outcome = status;
    const result = await run('--file', 'a.test.js');
    assert.equal(result.code, status === 'passed' ? 0 : 1);
    assert.deepEqual(calls, ['connect', join(cwd, 'a.test.js#run')]);
  }
  reused = false;

  outcome = 'invalid';
  const invalid = await run('--file', 'helper.js');
  assert.match(invalid.stderr, /Expected a nonempty MEU Test report/);
  assert.equal(invalid.code, 1);
  assert.equal(calls.at(-1), 'close');

  outcome = 'disconnect';
  const lost = await run('--dir', '.');
  assert.match(lost.stdout, /file errors: 1, files not run: 1/);
  assert.equal(calls.length, 3);
  assert.equal(calls.at(-1), 'close');

  outcome = 'passed';
  closeFails = true;
  const cleanup = await run('--file', 'helper.js', '--no-progress');
  assert.equal(cleanup.code, 1);
  assert.equal(cleanup.stdout, '1 passed, 0 failed');
  assert.match(cleanup.stderr, /Failed to close session one/);
  assert.doesNotMatch(cleanup.stderr, /✓ opens/);

  await mkdir(join(cwd, 'empty'));
  for (const args of [['--dir', 'empty'], ['--file', 'absent.js'], ['--dir', '.', '--file', 'helper.js']]) {
    assert.equal((await run(...args)).code, 1);
    assert.deepEqual(calls, []);
  }
});
