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
  const loads = [];
  const { exec } = await loadExec({ run: async (sessionId, operation) => {
    assert.equal(sessionId, 'one');
    return operation({ sdkScript: { exports: { loadModule: async module => loads.push(module), callModule: async call => { calls.push(call); return { value: 42 }; } } } });
  } });
  await writeFile(filePath, 'export default function() { return 1; }');
  assert.deepEqual(await exec({ script: filePath, sessionId: 'one' }), { value: 42 });
  await writeFile(filePath, 'export function inspect(args) { return args; }');
  await exec({ script: filePath + '#inspect', sessionId: 'one', args: [1, 2] });
  assert.notEqual(calls[0].path, calls[1].path);
  assert.match(loads[1].source, /export function inspect/);
  assert.equal(calls[1].method, 'inspect');
  assert.equal(calls[0].method, 'default');
  assert.equal(calls[0].args, undefined);
  assert.deepEqual(calls[1].args, [1, 2]);
  await assert.rejects(exec({ script: join(directory, 'missing.js'), sessionId: 'one' }), { code: 'ENOENT' });
});

test('exec propagates selection and RPC errors', async () => {
  const { exec } = await loadExec({ run: async () => { throw Object.assign(new Error('select a session'), { code: 'SESSION_REQUIRED' }); } });
  await assert.rejects(exec({ script: 'export default function() {}' }), { code: 'SESSION_REQUIRED' });
  const failing = await loadExec({ run: async (_id, operation) => operation({ sdkScript: { exports: {
    loadModule: async () => {}, callModule: async () => { throw new Error('script failed'); },
  } } }) });
  await assert.rejects(failing.exec({ script: 'export default function() {}' }), /script failed/);
});

test('exec uses CLI cwd for both files and inline code and clears it after failure', async context => {
  const directory = await mkdtemp(join(tmpdir(), 'meu-exec-context-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, 'probe.js');
  await writeFile(filePath, 'export default function() {}');
  const observed = [];
  let fail = false;
  async function invoke() {
    observed.push(session.activeCwd);
    if (fail) throw new Error('script failed');
    return null;
  }
  const session = { sdkScript: { exports: { loadModule: async () => {}, callModule: invoke, execCommand: invoke } } };
  const { exec, execCommand } = await loadExec({ run: async (_id, operation) => operation(session) });
  const cwd = process.cwd(); // Deliberately different from the script directory.
  for (const run of [
    () => exec({ script: filePath, cwd }),
    () => exec({ script: 'export default function() {}', cwd }),
    () => execCommand({ command: { name: 'inspect', action: 'source' }, cwd }),
  ]) {
    fail = false;
    await run();
    assert.equal(session.activeCwd, null);
    fail = true;
    await assert.rejects(run(), /script failed/);
    assert.equal(session.activeCwd, null);
    assert.deepEqual(observed.splice(0), [cwd, cwd]);
  }
});
