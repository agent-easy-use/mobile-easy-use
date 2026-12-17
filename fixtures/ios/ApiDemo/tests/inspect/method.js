import ObjC from 'frida-objc-bridge';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
const className = 'APISDKFixtureState';
const definition = { className, selector: '- single:' };
let state, watchId;
function callSingle(value) { return String(state.single_(value)); }
function readString(value) { return String(new ObjC.Object(value)); }
async function stopWatch() {
  const snapshot = await inspect.stop(watchId);
  expect(snapshot.error).toBe(undefined);
  watchId = undefined;
  return snapshot;
}
describe('inspect.method', () => {
  beforeEach(() => {
    state = ObjC.classes.APISDKFixtureState.sharedState();
    state.resetForCategory_scenario_('test', 'method');
  });
  afterEach(async () => { if (watchId) await stopWatch(); });
  test('default observation preserves native execution and stops collecting', async () => {
    watchId = await inspect.method.watch(definition);
    expect(callSingle('one')).toBe('single:one');
    const current = await inspect.current(watchId);
    expect(current.error).toBe(undefined);
    expect(current.data.length).toBe(1);
    expect(current.data[0].callId).toBe(undefined);
    expect(Number.isFinite(Date.parse(current.data[0].timestamp))).toBe(true);
    expect(current.data[0].threadId).toBeGreaterThan(0);
    expect('threadName' in current.data[0]).toBe(true);
    expect(current.data[0].status).toBe('returned');
    expect(current.data[0].enter).toBe(undefined);
    expect(current.data[0].durationMs).toBeGreaterThanOrEqual(0);
    expect(callSingle('two')).toBe('single:two');
    const expiredId = watchId;
    const stopped = await stopWatch();
    expect(stopped.data.length).toBe(2);
    expect(callSingle('three')).toBe('single:three');
    expect(Number(state.originalCallCount_('single:'))).toBe(3);
    expect(await inspect.stop(expiredId).catch(error => error.message)).toContain('Unknown watch ID');
    expect(await inspect.current(expiredId).catch(error => error.message)).toContain('Unknown watch ID');
  });
  test('filter selects calls and enter/leave capture native arguments and results', async () => {
    watchId = await inspect.method.watch({ ...definition, filter: value => readString(value) === 'keep' }, {
      stack: 3,
      enter: ({ receiver, args }) => ({ receiverClass: receiver.$className, input: readString(args[0]) }),
      leave: ({ args, result, exception }) => ({ input: readString(args[0]), output: readString(result), noException: exception === undefined }),
    });
    expect(callSingle('skip')).toBe('single:skip');
    expect(callSingle('keep')).toBe('single:keep');
    const result = await stopWatch();
    expect(result.data.length).toBe(1);
    expect(result.data[0].enter).toEqual({ receiverClass: className, input: 'keep' });
    expect(result.data[0].leave).toEqual({ input: 'keep', output: 'single:keep', noException: true });
    expect(result.data[0].stack.length).toBeGreaterThan(0);
    expect(result.data[0].stack.length).toBeLessThanOrEqual(3);
    expect(Number(state.originalCallCount_('single:'))).toBe(2);
  });
  test('static method observation preserves its native return', async () => {
    watchId = await inspect.method.watch({ className, selector: "+ staticValue" }, {
      leave: ({ result }) => ({ output: readString(result) }),
    });
    const owner = ObjC.classes.APISDKFixtureState;
    expect(String(owner.staticValue())).toBe('static-original');
    const result = await stopWatch();
    expect(result.data.map(record => record.leave.output)).toEqual(['static-original']);
  });
});
