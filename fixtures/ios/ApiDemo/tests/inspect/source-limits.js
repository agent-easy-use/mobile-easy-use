import { breakpoint, runNative } from '../common/debugger/helpers/fixture.js';
const { describe, test, expect, run } = Test.create();
export { run };
describe('inspect.source capacity', () => {
  test('evidence limit does not stop native execution or prevent later watches', async () => {
    let watchId = await inspect.source.watch(breakpoint());
    try {
      // Yield the App main queue between batches; a single 10,001-hit loop
      // would prevent UIKit and Frida's main-thread work from progressing.
      let completed = 0;
      while (completed < 10001) {
        const count = Math.min(100, 10001 - completed);
        const native = await runNative('oc', count);
        expect(native.values.length).toBe(count);
        expect(native.values.every(value => value === 15)).toBe(true);
        completed += count;
      }
      const result = await inspect.stop(watchId);
      expect(typeof result.error).toBe('string');
      expect(result.error).toContain('limit');
      watchId = undefined;
      expect(result.data.length).toBe(10000);
    } finally { if (watchId) await inspect.stop(watchId); }
    let next = await inspect.source.watch(breakpoint());
    try {
      expect((await runNative()).values).toEqual([15]);
      const captured = await inspect.stop(next);
      expect(captured.error).toBe(undefined);
      next = undefined;
      expect(captured.data.length).toBe(1);
    } finally { if (next) await inspect.stop(next); }
  });
});
