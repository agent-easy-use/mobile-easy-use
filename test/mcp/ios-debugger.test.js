import assert from 'node:assert/strict';
import { realpath, symlink, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { localSourcePath, readDebuggerConfig } from '../../src/server/ios/dwarf/config.js';
import test from 'node:test';

async function configFixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'meu-debugger-config-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, '.meu'));
  return { directory, configPath: join(directory, '.meu/config.json') };
}

test('symbol config resolves from config directory and preserves order and duplicates', async t => {
  const { directory, configPath } = await configFixture(t);
  const defaults = { dsymPaths: [], projectRootPath: directory, derivedDataPath: undefined, sourceMap: {} };
  assert.deepEqual(await readDebuggerConfig(directory), defaults);
  for (const config of [{}, { ios: { debugger: { dsymPaths: [] } } }]) {
    await writeFile(configPath, JSON.stringify(config));
    assert.deepEqual(await readDebuggerConfig(directory), defaults);
  }
  const paths = ['./symbols/A.dSYM', '/symbols/B.dSYM', './symbols/A.dSYM'];
  await writeFile(configPath, JSON.stringify({ ios: { debugger: { dsymPaths: paths } } }));
  const { dsymPaths: entries } = await readDebuggerConfig(directory);
  assert.equal(entries[0], join(configPath, '../symbols/A.dSYM'));
  assert.equal(entries[1], '/symbols/B.dSYM');
  assert.deepEqual(entries[0], entries[2]);
});

test('symbol config rejects malformed shape', async t => {
  const { directory, configPath } = await configFixture(t);
  for (const config of [null, [], { ios: null }, { ios: { debugger: [] } },
    { ios: { debugger: { dsymPaths: null } } }, { ios: { debugger: { dsymPaths: 'A.dSYM' } } }, { ios: { debugger: { dsymPaths: [''] } } }]) {
    await writeFile(configPath, JSON.stringify(config));
    await assert.rejects(readDebuggerConfig(directory), /Invalid|dsymPaths/);
  }
  await writeFile(configPath, '{');
  await assert.rejects(readDebuggerConfig(directory), /Invalid config/);
});

test('source maps use the first matching path prefix and resolve links against the project root', async t => {
  const { directory, configPath } = await configFixture(t);
  const root = join(directory, 'project');
  await mkdir(join(root, 'src'), { recursive: true });
  await symlink('src', join(root, 'linked'), 'dir');
  const file = join(root, 'src', 'Probe.m');
  await writeFile(file, '');
  const sourceMap = { '/build/s': 'missing', '/build': '.', '/build/src': 'missing', '.': 'linked' };
  await writeFile(configPath, JSON.stringify({ ios: { debugger: { projectRootPath: 'project', derivedDataPath: 'out', sourceMap } } }));
  const config = await readDebuggerConfig(directory);
  assert.equal(config.projectRootPath, root);
  assert.equal(config.derivedDataPath, join(root, 'out'));
  for (const path of ['/build/src/Probe.m', '/build/linked/Probe.m', './Probe.m', file]) {
    assert.equal(await localSourcePath(path, config), await realpath(file));
  }
  assert.equal(await localSourcePath('Generated.m', config), undefined);
  assert.equal(await localSourcePath('linked/Probe.m', { projectRootPath: root, sourceMap: {} }), await realpath(file));
});

test('rejects invalid project roots and source maps', async t => {
  const { directory, configPath } = await configFixture(t);
  for (const options of [{ derivedDataPath: '' }, { derivedDataPath: null }, { projectRootPath: '' }, { projectRootPath: null }, { sourceMap: [] },
    { sourceMap: null }, { sourceMap: { '/src': 42 } }, { sourceMap: { '': '.' } }]) {
    await writeFile(configPath, JSON.stringify({ ios: { debugger: options } }));
    await assert.rejects(readDebuggerConfig(directory), /projectRootPath|derivedDataPath|sourceMap/);
  }
});
