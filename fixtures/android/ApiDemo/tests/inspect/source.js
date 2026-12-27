const { source } = inspect;
import fixture from '../../app/src/main/java/com/agenteasyuse/mobileeasyuse/apidemo/state/DebuggerMvpFixture.java';
import { sourceLocation, reset, runNative } from '../common/debugger/helpers/fixture.js';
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
  test('rejects blank, comment-only and out-of-range source lines before registration', async () => {
    const { file } = sourceLocation();
    const lines = fixture.split('\n');
    for (const pattern of [/^\s*$/, /^\s*\/\//, /^\s*\*/, /^\s*\/\*\*/]) {
      const line = lines.findIndex(text => pattern.test(text)) + 1;
      const error = await source.watch({ file, line }).catch(e => e);
      expect(error.message).toContain(`:${line} is blank or contains only comments`);
    }
    const error = await source.watch({ file, line: lines.length + 1 }).catch(e => e);
    expect(error.message).toContain('outside the source file');
  });
  test('current is cumulative, condition precedes capture and stop freezes records', async () => {
    reset();
    const location = sourceLocation();
    watchId = await source.watch({ ...location, condition: ({ get }) => get('input') === 2 },
      { capture: { input: 'input', local: ({ get }) => get('local') }, stack: 2 });
    expect((await inspect.current(watchId)).data).toEqual([]);
    expect((await runNative('sequence', 2)).values).toEqual(['12', '14']);
    const current = await inspect.current(watchId);
    expect(current.location.status).toBe('bound');
    expect(typeof current.location.method).toBe('string');
    expect(Object.keys(current.data[0]).sort()).toEqual(['capture', 'stack', 'threadId', 'threadName', 'timestamp']);
    expect(Number.isFinite(Date.parse(current.data[0].timestamp))).toBe(true);
    expect(current.error).toBe(undefined);
    expect(current.data[0].capture).toEqual({ input: 2, local: 12 });
    expect(current.data[0].stack.length).toBeLessThanOrEqual(2);
    const frame = current.data[0].stack[0];
    expect(frame.fileName).toContain('DebuggerMvpFixture.java');
    expect(frame.lineNumber).toBe(location.line);
    expect('sourceFile' in frame).toBe(false);
    expect('line' in frame).toBe(false);
    const expiredId = watchId;
    const final = await stopWatch();
    expect(final).toEqual(current);
    reset();
    await runNative('sequence', 2);
    expect(await inspect.stop(expiredId).catch(error => error.message)).toContain('Unknown watch ID');
    expect(await inspect.current(expiredId).catch(error => error.message)).toContain('Unknown watch ID');
  });
  test('default capture and partial errors retain hit metadata', async () => {
    reset();
    const location = sourceLocation();
    watchId = await source.watch(location);
    await runNative();
    const result = await stopWatch();
    expect(result.data.length).toBe(1);
    expect(result.data[0].capture).toBe(undefined);
    expect(result.data[0].stack).toBe(undefined);
    watchId = await source.watch(location, { capture: { missing: 'absent', input: 'input' } });
    reset();
    await runNative();
    const beforeStop = await inspect.current(watchId);
    const partial = await inspect.stop(watchId);
    expect(partial).toEqual(beforeStop);
    watchId = undefined;
    expect(typeof partial.error).toBe('string');
    expect(partial.data[0].capture.input).toBe(1);
  });
  test('captured Java wrappers remain usable after stop while get expires', async () => {
    reset();
    let savedGet;
    const location = sourceLocation('BP_TYPE_Object');
    watchId = await source.watch(location, { capture: {
      object: ({ get }) => { savedGet = get; return get('local'); },
    } });
    const state = await runNative('typeObject');
    const first = await inspect.current(watchId);
    const object = first.data[0].capture.object;
    first.data[0].capture.object = null;
    const result = await stopWatch();
    expect(result.data[0].capture.object).toBe(object);
    expect(String(object.label.value)).toBe(state.values[0]);
    let message;
    try { savedGet('local'); } catch (error) { message = error.message; }
    expect(message).toMatch(/valid|expired|active/i);
  });

  test('capacity rejection preserves records while the native workload finishes', async () => {
    reset();
    const location = sourceLocation();
    watchId = await source.watch(location);
    const state = await runNative('sequence', 10001);
    const result = await inspect.stop(watchId);
    expect(state.tail).toBe(10001);
    expect(typeof result.error).toBe('string');
    expect(result.error).toMatch(/limit|capacity/i);
    watchId = undefined;
    expect(result.data.length).toBe(10000);
  });

  test('reads arguments, locals, thread and bounded frames without changing native results', async () => {
    reset();
    const location = sourceLocation();
    watchId = await source.watch(location, { capture: { input: 'input', local: 'local' }, stack: 3 });
    expect((await runNative()).values).toEqual(['12']);
    const result = await stopWatch();
    expect(result.data[0].capture).toEqual({ input: 1, local: 11 });
    expect(result.data[0].threadName).toBe('debugger-mvp-worker');
    expect(result.data[0].stack.length).toBeGreaterThan(0);
    expect(result.data[0].stack.length).toBeLessThanOrEqual(3);
  });

  test('same-location watchers filter independently and survive peer removal', async () => {
    reset();
    const location = sourceLocation();
    let first = await source.watch({ ...location, condition: ({ get }) => get('input') === 1 },
      { capture: { input: 'input' } });
    try {
      watchId = await source.watch({ ...location, condition: ({ get }) => get('input') === 2 },
        { capture: { input: 'input' } });
      await runNative('sequence', 2);
      const firstSnapshot = await inspect.stop(first);
      if (!firstSnapshot.error) first = undefined;
      expect(firstSnapshot.data.map(record => record.capture.input)).toEqual([1]);
      reset();
      await runNative('sequence', 2);
      const snapshot = await stopWatch();
      expect(snapshot.data.map(record => record.capture.input)).toEqual([2, 2]);
    } finally { if (first) await inspect.stop(first); }
  });

  test('concurrent hits retain each input exactly once and repeated stop returns the same records', async () => {
    reset();
    const location = sourceLocation();
    watchId = await source.watch(location, { capture: { input: 'input' } });
    const state = await runNative('concurrent', 5);
    const [result, repeated] = await Promise.all([inspect.stop(watchId), inspect.stop(watchId)]);
    if (!result.error) watchId = undefined;
    expect(result.error).toBe(undefined);
    expect(result.data.length).toBe(20);
    expect(result.data.every(record => !('hitId' in record))).toBe(true);
    expect(result.data.map(record => record.capture.input).sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(repeated).toEqual(result);
    expect(state.tail).toBe(20);
  });

  test('capture fields share get during a hit and cannot use it afterward', async () => {
    reset();
    let saved;
    const location = sourceLocation();
    watchId = await source.watch(location, { capture: {
      first: ({ get }) => { saved = get; return get('input'); }, second: () => saved('local'),
    } });
    await runNative();
    const snapshot = await stopWatch();
    expect(snapshot.data[0].capture).toEqual({ first: 1, second: 11 });
    let message;
    try { saved('input'); } catch (error) { message = error.message; }
    expect(message).toMatch(/only valid during/);
  });

  test('source line selects the overload and reports the bound method', async () => {
    reset();
    watchId = await source.watch(sourceLocation('BP_OVERLOAD_INT'), { capture: { value: 'value' } });
    expect((await inspect.current(watchId)).location.method).toMatch(/DebuggerMvpFixture;\.overloaded\(I\)/);
    expect((await runNative('overloaded')).values).toEqual(['1']);
    const snapshot = await stopWatch();
    expect(snapshot.data[0].capture.value).toBe(1);
  });

});
