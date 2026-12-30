import Java from 'frida-java-bridge';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
const className = 'com.agenteasyuse.mobileeasyuse.apidemo.state.SdkFixtureState';
const definition = { className, method: 'single', argumentTypes: ['java.lang.String'] };
let state, overrideId;
function callSingle(value) { return String(state.single(value)); }
function readString(value) { return String(value); }
describe('override.method', () => {
  beforeEach(() => {
    state = Java.use(className).getInstance();
    state.reset();
  });
  afterEach(async () => {
    if (overrideId) await override.remove(overrideId);
    overrideId = undefined;
  });
  test('constant replacement bypasses native body and remove restores it', async () => {
    overrideId = await override.method(definition, "replacement");
    expect(callSingle('inside')).toBe('replacement');
    expect(state.getOriginalCallCount('single')).toBe(0);
    const expiredId = overrideId;
    await override.remove(overrideId);
    overrideId = undefined;
    expect(callSingle('outside')).toBe('single:outside');
    expect(state.getOriginalCallCount('single')).toBe(1);
    expect(await override.remove(expiredId).catch(error => error.message)).toContain('Unknown override ID');
  });
  test('filter and replacement callback receive original arguments', async () => {
    overrideId = await override.method({ ...definition, filter: value => readString(value) === 'keep' }, value => {
      const replacement = `changed:${readString(value)}`;
      return replacement;
    });
    expect(callSingle('skip')).toBe('single:skip');
    expect(callSingle('keep')).toBe('changed:keep');
    expect(state.getOriginalCallCount('single')).toBe(1);
    await override.remove(overrideId);
    overrideId = undefined;
    expect(callSingle('keep')).toBe('single:keep');
  });
  test('static method replacement restores independently', async () => {
    const owner = Java.use(className);
    overrideId = await override.method({ className, method: "staticValue" }, "static-replaced");
    expect(String(owner.staticValue())).toBe('static-replaced');
    await override.remove(overrideId);
    overrideId = undefined;
    expect(String(owner.staticValue())).toBe('static-original');
  });
  test('primitive return replacement preserves the platform return contract', async () => {
    overrideId = await override.method({ className, method: "featureForScope" }, true);
    // Android uses Java bridge conversion; iOS BOOL replacement uses its native ABI value.
    expect(Boolean(state.featureForScope('disabled-scope'))).toBe(true);
    await override.remove(overrideId);
    overrideId = undefined;
    expect(Boolean(state.featureForScope('disabled-scope'))).toBe(false);
  });
  test('missing argumentTypes lists the available overloads', async () => {
    const message = await override.method({ className, method: 'overloaded' }, 'replacement').catch(error => error.message);
    expect(message).toContain('["int"]');
    expect(message).toContain('["java.lang.String"]');
  });
  test('selecting an overload leaves other signatures unchanged', async () => {
    overrideId = await override.method({ className, method: 'overloaded', argumentTypes: ['int'] }, value => `changed:${value}`);
    expect(String(state.overloaded.overload('int').call(state, 7))).toBe('changed:7');
    expect(String(state.overloaded.overload('java.lang.String').call(state, 'seven'))).toBe('string:seven');
    await override.remove(overrideId);
    overrideId = undefined;
    expect(String(state.overloaded.overload('int').call(state, 7))).toBe('int:7');
  });
  test('duplicate method replacement is rejected and the first override stays active', async () => {
    overrideId = await override.method(definition, 'first');
    let failure, unexpectedRemove;
    try { unexpectedRemove = await override.method(definition, 'second'); }
    catch (error) { failure = error; }
    try {
      expect(String(failure)).toContain('already has an implementation');
      expect(callSingle('inside')).toBe('first');
    } finally {
      if (unexpectedRemove) await override.remove(unexpectedRemove);
    }
    await override.remove(overrideId);
    overrideId = undefined;
    expect(callSingle('outside')).toBe('single:outside');
  });
});
