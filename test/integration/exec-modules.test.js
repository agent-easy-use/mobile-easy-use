import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { loadEntryModule } from '../../src/server/exec/modules.js';
import { installRuntimeRpc } from '../../sdk/common/runtime.js';

test('exec and callback entries have independent state and share imported dependencies', async t => {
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
  const { path: first, method } = await loadEntryModule(sdk, './main.js#next', root);
  assert.equal(method, 'next');
  assert.ok(first.startsWith(entry + '?exec='));
  assert.deepEqual([...registered.keys()], [counter, lib, first]);
  assert.equal(await sdk.callModule({ path: first, method: 'next' }), 1);

  // An already-loaded import must work even if the host can no longer read it.
  await rm(lib);
  await rm(counter);
  const { path: inline, method: defaultExport } = await loadEntryModule(sdk, `
    import { next } from "./lib.js";
    export default async function({ offset }) { return next() + offset; }
    export function received(...args) { return args; }
    export const value = 1;
  `, root);
  assert.ok(inline.startsWith(join(root, '__meu_inline__.js?exec=')));
  assert.equal(await sdk.callModule({ path: inline, method: defaultExport, args: { offset: 10 } }), 12);
  const call = { path: inline, method: 'received' };
  assert.deepEqual(await sdk.callModule(call), []);
  for (const args of [null, false, 0, '', [], [1, 2], { id: 1 }]) {
    assert.deepEqual(await sdk.callModule({ ...call, args }), [args]);
  }
  await assert.rejects(sdk.callModule({ path: inline, method: 'value' }), /Function not found/);

  const hooks = join(root, 'hooks.js');
  await writeFile(hooks, `
    import { next } from "./lib.js";
    let hits = 0;
    export default function record() { return { local: ++hits, shared: next() }; }
    export { record as onLeave };
  `);
  const loadCallback = script => loadEntryModule(sdk, script, root);
  const enterJs = await loadCallback('./hooks.js');
  const leaveJs = await loadCallback('./hooks.js#onLeave');
  assert.notEqual(enterJs.path, leaveJs.path);

  let callbacks;
  globalThis.inspect = { method: { watch(_definition, options) { callbacks = options; } } };
  t.after(() => { delete globalThis.inspect; });
  const watch = { name: 'inspect', action: 'method', definition: {} };
  await sdk.execCommand({ ...watch, enterJs, leaveJs });
  assert.deepEqual(callbacks.enter(), { local: 1, shared: 3 });
  assert.deepEqual(callbacks.enter(), { local: 2, shared: 4 });
  assert.deepEqual(callbacks.leave(), { local: 1, shared: 5 });

  await writeFile(hooks, 'export default () => "updated";');
  await sdk.execCommand({ ...watch, enterJs: await loadCallback('./hooks.js') });
  assert.equal(callbacks.enter(), 'updated');

  for (const [script, reason] of [
    ['./hooks.js#missing', /Function not found/],
    ['() => true', /Function not found/],
    ['export default async () => true', /synchronous function/],
  ]) {
    const filterJs = await loadCallback(script);
    await assert.rejects(sdk.execCommand({ ...watch, filterJs }), reason);
  }

  await t.test('source conditions use callbacks on both platforms', async t => {
    let condition;
    const install = definition => { condition = definition.condition; };
    globalThis.inspect.source = { watch: install };
    globalThis.override = { source: install };
    t.after(() => { delete globalThis.Java; delete globalThis.override; });
    await writeFile(hooks, 'export const matches = ({ get }) => get("input") === 2;');
    const commands = [
      { name: 'inspect', action: 'source', definition: {} },
      { name: 'override', action: 'source', definition: {}, values: { count: 1 } },
    ];
    for (const command of commands) {
      globalThis.Java = {};
      const reference = await loadCallback('./hooks.js#matches');
      await sdk.execCommand({ ...command, conditionJs: reference });
      assert.equal(condition({ get: () => 2 }), true);
      assert.equal(condition({ get: () => 1 }), false);
      const bare = await loadCallback('() => true');
      await assert.rejects(sdk.execCommand({ ...command, conditionJs: bare }), /Function not found/);

      delete globalThis.Java;
      await sdk.execCommand({ ...command, conditionJs: reference });
      assert.equal(condition({ get: () => 2 }), true);
      if (command.name === 'override') {
        await assert.rejects(sdk.execCommand({ ...command, earlyReturn: '1' }), /Android/);
      }
    }
  });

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
  await assert.rejects(loadEntryModule(sdk, entry), {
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
    await assert.rejects(loadEntryModule(sdk, entry), error => {
      assert.match(error.message, reason);
      assert.ok(error.message.includes(entry));
      return true;
    });
  }
});
