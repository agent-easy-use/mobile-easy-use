const { source } = inspect;
import { breakpoint, runNative } from '../common/debugger/helpers/fixture.js';
const { describe, test, afterEach, expect, run } = Test.create();
export { run };
let watchId;
async function stopWatch() {
  const snapshot = await inspect.stop(watchId);
  expect(snapshot.error).toBe(undefined);
  watchId = undefined;
  return snapshot;
}
describe('inspect.source', () => {
  afterEach(async () => { if (watchId) await stopWatch(); });
  test('current reads accumulated evidence and stop freezes it', async () => {
    watchId = await source.watch(breakpoint(), { capture: { price: 'price' }, stack: 2 });
    expect((await inspect.current(watchId)).data).toEqual([]);
    expect((await runNative()).values).toEqual([15]);
    const current = await inspect.current(watchId);
    expect(current.error).toBe(undefined);
    expect('hitId' in current.data[0]).toBe(false);
    expect(Number.isFinite(Date.parse(current.data[0].timestamp))).toBe(true);
    expect(current.data[0].threadId).toBeGreaterThan(0);
    expect(current.data[0].capture).toEqual({ price: 10 });
    expect(current.data[0].stack.length).toBeLessThanOrEqual(2);
    const frame = current.data[0].stack[0];
    expect(frame.fileName).toContain('APIDebuggerFixture.m');
    expect(frame.lineNumber).toBe(breakpoint().line);
    expect('sourceFile' in frame).toBe(false);
    expect('line' in frame).toBe(false);
    const editable = await inspect.current(watchId);
    editable.data[0].capture.price = 99;
    expect(await inspect.current(watchId)).toEqual(current);
    const expiredId = watchId;
    const final = await stopWatch();
    expect(final).toEqual(current);
    await runNative();
    expect(await inspect.stop(expiredId).catch(error => error.message)).toContain('Unknown watch ID');
    expect(await inspect.current(expiredId).catch(error => error.message)).toContain('Unknown watch ID');
  });
  test('default records count hits without implicit capture or stack', async () => {
    watchId = await source.watch(breakpoint());
    await runNative();
    const result = await stopWatch();
    expect(result.data.length).toBe(1);
    expect(Object.keys(result.data[0]).sort()).toEqual(['threadId', 'threadName', 'timestamp']);
    expect(result.data[0].capture).toBe(undefined);
    expect(result.data[0].stack).toBe(undefined);
  });
  for (const language of ['oc', 'swift']) {
    test(`${language} conditions filter native hits before expression capture`, async () => {
      watchId = await source.watch({ ...breakpoint(language), condition: 'price == 999' }, {
        capture: { price: 'price' },
      });
      expect((await runNative(language)).values).toEqual([15]);
      const rejected = await stopWatch();
      expect(rejected.data).toEqual([]);
      watchId = await source.watch({ ...breakpoint(language), condition: 'price == 10' }, {
        capture: { price: 'price', computed: 'price * 2', label: 'label' },
      });
      expect((await runNative(language)).values).toEqual([15]);
      const accepted = await stopWatch();
      expect(accepted.data.length).toBe(1);
      expect(accepted.data[0].capture).toEqual({ price: 10, computed: 20, label: 'hello 世界' });
    });
  }
});
