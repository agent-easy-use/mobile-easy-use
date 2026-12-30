import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesCondition } from '../../sdk/ios/common/debugger/source.js';
import { loadModule } from '../mcp/helpers/server-modules.js';

test('iOS source conditions require a synchronous boolean result', async () => {
  const { source } = await loadModule('../../../sdk/ios/inspect/source.js', {
    '../common/thread.js': { currentThreadName: () => 'main' },
    '../common/debugger/values.js': { readVariable: () => 2 },
    '../common/debugger/source.js': {
      matchesCondition,
      prepareSourceHook: async () => ({ method: 'probe' }),
      attachSourceHook(_pc, onHit) {
        onHit({});
        return () => {};
      },
    },
  });
  const watch = async condition => (await source.watch({ condition })).stop();
  const get = () => 2;
  assert.equal(matchesCondition(({ get }) => get('price') > 1, get), true);
  assert.equal(matchesCondition(() => false, get), false);
  const skipped = await watch(({ get }) => get('price') > 2);
  assert.deepEqual(skipped.data, []);
  assert.equal(skipped.error, undefined);
  for (const result of ['false', 1, null, undefined, Promise.resolve(false)]) {
    const snapshot = await watch(() => result);
    assert.deepEqual(snapshot.data, []);
    assert.match(snapshot.error, /condition: Condition must return boolean/);
  }
});
