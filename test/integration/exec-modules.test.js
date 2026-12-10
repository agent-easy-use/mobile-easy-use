import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { loadEntryModule } from '../../src/server/exec/modules.js';
import { installRuntimeRpc } from '../../sdk/common/runtime.js';

test('file and inline entries share dependencies and module state across executions', async t => {
  const root = await mkdtemp(join(tmpdir(), 'meu exec '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const counter = join(root, 'counter.mjs');
  const lib = join(root, 'lib.js');
  const entry = join(root, 'main.js');
  await writeFile(counter, 'let n = 0; export function next() { return ++n }');
  await writeFile(lib, 'export {next} from "./counter.mjs"');
  await writeFile(entry, 'import "./lib.js"; export {next} from "./sub/../counter.mjs"');

  const registered = new Map();
  globalThis.rpc = {};
  globalThis.Script = { async load(path, source) {
    const module = new vm.SourceTextModule(source, { identifier: path });
    await module.link(name => registered.get(name));
    await module.evaluate();
    registered.set(path, module);
    return module.namespace;
  } };
  t.after(() => { delete globalThis.rpc; delete globalThis.Script; });
  installRuntimeRpc();
  const sdk = rpc.exports;
  await assert.rejects(sdk.callModule({ path: entry, method: 'next' }), /Module not loaded/);
  const first = await loadEntryModule(sdk, { filePath: entry });
  assert.ok(first.startsWith(entry + '?exec='));
  assert.deepEqual([...registered.keys()], [counter, lib, first]);
  assert.equal(await sdk.callModule({ path: first, method: 'next' }), 1);

  // An already-loaded import must work even if the host can no longer read it.
  await rm(lib);
  await rm(counter);
  const inline = await loadEntryModule(sdk, { cwd: root, source: `
    import { next } from "./lib.js";
    export async function main({ offset }) { return next() + offset; }
    export function received(...args) { return args; }
    export const value = 1;
  ` });
  assert.ok(inline.startsWith(join(root, '__meu_inline__.js?exec=')));
  assert.equal(await sdk.callModule({ path: inline, method: 'main', args: { offset: 10 } }), 12);
  const call = { path: inline, method: 'received' };
  assert.deepEqual(await sdk.callModule(call), []);
  for (const args of [null, false, 0, '', [], [1, 2], { id: 1 }]) {
    assert.deepEqual(await sdk.callModule({ ...call, args }), [args]);
  }
  await assert.rejects(sdk.callModule({ path: inline, method: 'value' }), /Function not found/);

  const broken = join(root, 'fixed.js');
  await assert.rejects(sdk.loadModule({ path: broken, source: 'export const =' }));
  assert.deepEqual(sdk.filterUnloadedModules([broken]), [broken]);
  await Promise.all([
    sdk.loadModule({ path: broken, source: 'export const x = 1' }),
    sdk.loadModule({ path: broken, source: 'export const x = 2' }),
  ]);
  assert.equal(registered.get(broken).namespace.x, 1);
  assert.deepEqual(sdk.filterUnloadedModules([broken]), []);
});

test('rejects cycles, missing dependencies and unsupported imports with the importer', async t => {
  const root = await mkdtemp(join(tmpdir(), 'meu exec '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const entry = join(root, 'a.js');
  const child = join(root, 'b.js');
  const sdk = { filterUnloadedModules: paths => paths };
  await writeFile(child, 'export * from "./a.js"');
  await writeFile(entry, 'import "./b.js"');
  await assert.rejects(loadEntryModule(sdk, { filePath: entry }), {
    message: `Circular import: ${entry} -> ${child} -> ${entry}`,
  });
  for (const [code, reason] of [
    ['import "./missing.js"', /Cannot read.*missing\.js/],
    ['import "./no-extension"', /Expected .js or .mjs/],
    ['export * from "some-package"', /Non-relative import/],
    ['import "node:fs"', /Node builtin/],
    ['import "fs"', /Node builtin/],
    ['export const lazy = () => import("./b.js")', /Dynamic import/],
  ]) {
    await writeFile(entry, code);
    await assert.rejects(loadEntryModule(sdk, { filePath: entry }), error => {
      assert.match(error.message, reason);
      assert.ok(error.message.includes(entry));
      return true;
    });
  }
});
