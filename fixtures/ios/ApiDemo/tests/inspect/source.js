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
    expect(current.location.status).toBe('bound');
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
  test('an Objective-C block exposes its loop local and captured outer argument', async () => {
    watchId = await source.watch(breakpoint('oc', 'BP_OC_BLOCK'), {
      capture: { index: 'i', count: 'count' },
    });
    expect((await runNative('oc', 2)).values).toEqual([15, 15]);
    expect((await stopWatch()).data.map(hit => hit.capture)).toEqual([
      { index: 0, count: 2 }, { index: 1, count: 2 },
    ]);
  });
  test('Swift optionals expose nil as null', async () => {
    watchId = await source.watch(breakpoint('swift'), { capture: { page: 'empty', text: 'query' } });
    await runNative('swift');
    expect((await stopWatch()).data[0].capture).toEqual({ page: null, text: null });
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
  test('two observers share a line, filter independently and expire get after a hit', async () => {
    let saved;
    const point = breakpoint();
    watchId = await source.watch(point, { capture: { price: 'price' } });
    const other = await source.watch(point, {
      capture: { input: ({ get }) => { saved = get; return get('input'); }, bad: 'missing' },
    });
    try {
      await runNative();
      const partial = await inspect.current(other);
      expect(partial.error).toContain('missing');
      expect(partial.data[0].capture.input).toBe(10);
      let expired;
      try { saved('input'); } catch (error) { expired = error.message; }
      expect(expired).toContain('only valid');
    } finally { await inspect.stop(other); }
    await runNative();
    expect((await stopWatch()).data.length).toBe(2);
  });
  for (const language of ['oc', 'swift']) {
    test(`${language} adjacent watches can be stopped and immediately reinstalled`, async () => {
      const point = breakpoint(language);
      for (let i = 0; i < 10; i++) {
        watchId = await source.watch(point, { capture: { price: 'price' } });
        let next;
        try {
          next = await source.watch({ ...point, line: point.line + 1 });
          expect((await runNative(language, 2)).values).toEqual([15, 15]);
        } finally {
          if (next) expect((await inspect.stop(next)).data.length).toBe(2);
        }
        await runNative(language);
        const result = await stopWatch();
        expect(result.data.map(r => r.capture.price)).toEqual([10, 10, 10]);
      }
    });
    test(`${language} conditions filter native hits before JS capture`, async () => {
      watchId = await source.watch({ ...breakpoint(language), condition: ({ get }) => get('price') === 999 }, {
        capture: { price: 'price' },
      });
      expect((await runNative(language)).values).toEqual([15]);
      const rejected = await stopWatch();
      expect(rejected.data).toEqual([]);
      watchId = await source.watch({ ...breakpoint(language), condition: ({ get }) => get('price') === 10 }, {
        capture: { price: 'price', computed: ({ get }) => get('price') * 2, label: 'label' },
      });
      expect((await runNative(language)).values).toEqual([15]);
      const accepted = await stopWatch();
      expect(accepted.data.length).toBe(1);
      expect(accepted.data[0].capture).toEqual({ price: 10, computed: 20, label: 'hello 世界' });
    });
  }
});
