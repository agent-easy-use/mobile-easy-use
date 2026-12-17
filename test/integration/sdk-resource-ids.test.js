import assert from 'node:assert/strict';
import test from 'node:test';
import { createInspect } from '../../sdk/common/inspect.js';
import { createOverride } from '../../sdk/common/override.js';
import { execCommand } from '../../sdk/common/cli/index.js';

test('override IDs work across SDK and command calls, including cleanup retries', async t => {
  let attempts = 0;
  const method = () => async () => {
    if (++attempts === 1) throw new Error('cleanup failed');
  };
  globalThis.override = createOverride({ method });
  t.after(() => { delete globalThis.override; });
  const definition = { className: 'Cart', method: 'count' };
  const id = await override.method(definition, 0);
  const command = { name: 'override', action: 'remove', overrideId: id };
  assert.equal(typeof id, 'string');
  assert.deepEqual(await execCommand({ name: 'override', action: 'list' }), [{ overrideId: id, definition }]);
  await assert.rejects(execCommand(command), /cleanup failed/);
  assert.match(override.list()[0].error, /cleanup failed/);
  await Promise.all([override.remove(id), execCommand(command)]);
  assert.equal(attempts, 2);
  await assert.rejects(override.remove(id), /Unknown override ID/);

  const { overrideId } = await execCommand({ name: 'override', action: 'method', definition, returnValue: 0 });
  await override.remove(overrideId);
  assert.deepEqual(override.list(), []);
});

test('SDK and commands share watch IDs and preserve partial data through cleanup retries', async t => {
  const snapshot = { data: [{ message: 'captured' }], error: 'limit' };
  const log = { watch: () => ({
    status: 'registered',
    current: () => snapshot,
    stop() {
      if (this.status === 'registered' && !this.retried) {
        this.retried = true;
        return { ...snapshot, error: 'cleanup failed' };
      }
      this.status = 'removed';
      return snapshot;
    },
  }) };
  globalThis.inspect = createInspect({ log });
  t.after(() => { delete globalThis.inspect; });
  const id = await inspect.log.watch(['Cart']);
  assert.equal(typeof id, 'string');
  assert.deepEqual(await execCommand({ name: 'inspect', action: 'current', watchId: id }), snapshot);
  assert.equal((await inspect.stop(id)).error, 'cleanup failed');
  assert.deepEqual(await execCommand({ name: 'inspect', action: 'stop', watchId: id }), snapshot);
  await assert.rejects(inspect.current(id), /Unknown watch ID/);
  const { watchId } = await execCommand({ name: 'inspect', action: 'log', tags: ['Cart'] });
  assert.deepEqual(await inspect.current(watchId), snapshot);
});
