import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from '../mcp/helpers/server-modules.js';

test('Android source conditions reject non-boolean results before capture', async () => {
  const { source } = await loadModule('../../../sdk/android/inspect/source.js', {
    'frida-java-bridge': { default: { performNow: fn => fn() } },
    '../common/debugger/source.js': { resolveSource: async () => ({}) },
    '../common/debugger/native.js': {
      backend: () => ({}), check() {}, hitFactory() {}, takeString() {}, readVariable() {},
    },
    '../common/debugger/index.js': {
      registerBreakpoint(_source, _line, { onHit }) {
        onHit({});
        return { getLocationResult: () => ({}), remove() {} };
      },
    },
  });
  const watch = async condition => (await source.watch({ condition })).stop();
  await assert.rejects(watch(async () => true), /synchronous condition/);
  assert.equal((await watch(() => false)).error, undefined);
  for (const value of ['false', 1, 0, null, undefined, Promise.resolve(false)]) {
    const snapshot = await watch(() => value);
    assert.deepEqual(snapshot.data, []);
    assert.match(snapshot.error, /condition: Condition must return boolean/);
  }
});
