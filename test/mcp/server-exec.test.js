import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadExec } from './helpers/server-modules.js';

test('server reads the current file and gives each execution a unique module name', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'meu-exec-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, 'probe.js');
  const calls = [];
  const { exec } = await loadExec({ run: async (sessionId, operation) => {
    assert.equal(sessionId, 'one');
    return operation({ sdkScript: { exports: { callFunction: async (...args) => { calls.push(args); return { value: 42 }; } } } });
  } });
  await writeFile(filePath, 'export function main() { return 1; }');
  assert.deepEqual(await exec({ filePath, sessionId: 'one' }), { value: 42 });
  await writeFile(filePath, 'export function inspect(args) { return args; }');
  await exec({ filePath, sessionId: 'one', method: 'inspect', args: [1, 2] });
  assert.notEqual(calls[0][0], calls[1][0]);
  assert.match(calls[1][1], /export function inspect/);
  assert.equal(calls[1][2], 'inspect');
  assert.deepEqual(calls[0][3], []);
  assert.deepEqual(calls[1][3], [[1, 2]]);
  await assert.rejects(exec({ filePath: join(directory, 'missing.js'), sessionId: 'one' }), { code: 'ENOENT' });
});

test('exec propagates selection and RPC errors', async () => {
  const { exec } = await loadExec({ run: async () => { throw Object.assign(new Error('select a session'), { code: 'SESSION_REQUIRED' }); } });
  await assert.rejects(exec({ source: 'export function main() {}' }), { code: 'SESSION_REQUIRED' });
  const failing = await loadExec({ run: async (_id, operation) => operation({ sdkScript: { exports: {
    callFunction: async () => { throw new Error('script failed'); },
  } } }) });
  await assert.rejects(failing.exec({ source: 'export function main() {}' }), /script failed/);
});

test('exec uses CLI cwd for both files and inline code and clears it after failure', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'meu-exec-context-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, 'probe.js');
  await writeFile(filePath, 'export function main() {}');
  const observed = [];
  let fail = false;
  const session = { sdkScript: { exports: { callFunction: async () => {
    observed.push(session.activeCwd);
    if (fail) throw new Error('script failed');
    return null;
  } } } };
  const { exec } = await loadExec({ run: async (_id, operation) => operation(session) });
  const cwd = process.cwd(); // Deliberately different from the script directory.
  await exec({ filePath, cwd });
  assert.equal(session.activeCwd, null);
  fail = true;
  await assert.rejects(exec({ filePath, cwd }), /script failed/);
  assert.equal(session.activeCwd, null);
  fail = false;
  await exec({ source: 'export function main() {}', cwd });
  assert.deepEqual(observed, [cwd, cwd, cwd]);
  assert.equal(session.activeCwd, null);
});
