import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { loadEntryModule } from '../../src/server/exec/modules.js';

for (const platform of ['android', 'ios']) {
  test(`${platform} ApiDemo probe imports its preset functions directly`, async () => {
    const modules = new Map();
    const sdk = {
      filterUnloadedModules: paths => paths.filter(path => !modules.has(path)),
      async loadModule({ path, source }) {
        const module = new vm.SourceTextModule(source, { identifier: path });
        await module.link(specifier => modules.get(specifier));
        await module.evaluate();
        modules.set(path, module);
      },
    };
    const probe = `./fixtures/${platform}/ApiDemo/probe/presets/probe.js#verifyPresets`;
    const { path, method } = await loadEntryModule(sdk, probe);
    assert.equal(typeof modules.get(path).namespace[method], 'function');
  });
}
