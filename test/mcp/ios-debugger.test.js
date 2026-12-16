import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readDebuggerSymbols } from '../../src/server/ios/debugger/config.js';
import test from 'node:test';
import { IOSDebuggerSession } from '../../src/server/ios/debugger/session.js';

async function configFixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'meu-debugger-config-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, '.meu'));
  return { directory, configPath: join(directory, '.meu/config.json') };
}

test('symbol config resolves from config directory and preserves order and duplicates', async t => {
  const { configPath } = await configFixture(t);
  assert.deepEqual(await readDebuggerSymbols(configPath), []);
  for (const config of [{}, { ios: { debugger: { dsymPaths: [] } } }]) {
    await writeFile(configPath, JSON.stringify(config));
    assert.deepEqual(await readDebuggerSymbols(configPath), []);
  }
  const paths = ['./symbols/A.dSYM', '/symbols/B.dSYM', './symbols/A.dSYM'];
  await writeFile(configPath, JSON.stringify({ ios: { debugger: { dsymPaths: paths } } }));
  const entries = await readDebuggerSymbols(configPath);
  assert.deepEqual(entries.map(item => item.path), paths);
  assert.equal(entries[0].resolvedPath, join(configPath, '../symbols/A.dSYM'));
  assert.equal(entries[1].resolvedPath, '/symbols/B.dSYM');
  assert.deepEqual(entries[0], entries[2]);
});

test('symbol config rejects malformed shape before starting a debugger', async t => {
  const { configPath } = await configFixture(t);
  for (const config of [null, [], { ios: null }, { ios: { debugger: [] } },
    { ios: { debugger: { dsymPaths: null } } }, { ios: { debugger: { dsymPaths: 'A.dSYM' } } }, { ios: { debugger: { dsymPaths: [''] } } }]) {
    await writeFile(configPath, JSON.stringify(config));
    await assert.rejects(readDebuggerSymbols(configPath), /Invalid|dsymPaths/);
  }
  await writeFile(configPath, '{');
  await assert.rejects(readDebuggerSymbols(configPath), /Invalid config/);
});

test('concurrent LLDB closes share detach and retry after failure', async () => {
  let resolveDetach;
  let requests = 0;
  let ended = 0;
  const session = Object.create(IOSDebuggerSession.prototype);
  session.closed = false;
  session.transport = { end() { ended++; } };
  session.request = () => {
    requests++;
    return new Promise(resolve => { resolveDetach = resolve; });
  };
  const first = session.close();
  assert.equal(session.close(), first);
  assert.equal(session.closed, false);
  resolveDetach();
  await first;
  await session.close();
  assert.equal(requests, 1);
  assert.equal(ended, 1);

  session.closed = false;
  session.closing = undefined;
  session.request = async () => { throw new Error('detach failed'); };
  await assert.rejects(session.close(), /detach failed/);
  assert.equal(session.closed, false);
  session.request = async () => {};
  await session.close();
  assert.equal(session.closed, true);
});
