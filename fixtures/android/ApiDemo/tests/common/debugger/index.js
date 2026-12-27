import Java from 'frida-java-bridge';
import { stripComments } from '../../../../../../sdk/android/common/debugger/source.js';
import { registerBreakpoint } from '../../../../../../sdk/android/common/debugger/index.js';
import { backend, check, readVariable } from '../../../../../../sdk/android/common/debugger/native.js';
import { sourceLocation, className, reset, runNative } from './helpers/fixture.js';

const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
const removals = [];

// This suite tests the resource layer directly; public capture/write behavior lives in inspect/override suites.
function registerSource(marker, onHit, onFinish) {
  let breakpoint;
  Java.performNow(() => {
    const target = { file: 'DebuggerMvpFixture.java', packageName: 'com.agenteasyuse.mobileeasyuse.apidemo.state' };
    breakpoint = registerBreakpoint(target, sourceLocation(marker).line, { onHit, onFinish });
  });
  removals.push(breakpoint.remove);
  return breakpoint;
}

function register(onHit, onFinish) {
  return registerSource('BP_SEQUENCE', onHit, onFinish).remove;
}

describe('Kotlin source lines', () => {
  test('keeps nested template strings and masks only real comments', () => {
    const code = 'val text = "${items.map { format("/*") }} ${format("${name}//")} https://host"';
    const comment = '/* outer /* nested */ end */';
    const source = code + ' // note\r\n' + comment + ' run()';
    expect(stripComments(source, true)).toBe(code + '        \r\n' + ' '.repeat(comment.length) + ' run()');
  });
});

describe('JVMTI breakpoint resources', () => {
  beforeEach(reset);
  afterEach(async () => {
    const results = await Promise.allSettled(removals.splice(0).map(remove => remove()));
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  });

  test('each native hit reaches onHit then onFinish without changing App behavior', async () => {
    const events = [];
    const remove = register(hit => events.push(['hit', hit.toString()]), (hit, error) => {
      events.push(['finish', hit.toString(), error]);
    });
    expect((await runNative()).values).toEqual(['12']);
    await remove();
    expect(events.length).toBe(2);
    expect(events[0][0]).toBe('hit');
    expect(events[1]).toEqual(['finish', events[0][1], 0]);
    reset();
    await runNative();
    expect(events.length).toBe(2);
  });

  test('same-location registrations survive peer removal', async () => {
    let firstHits = 0, secondHits = 0;
    const errors = [];
    const finish = (_hit, error) => { if (error) errors.push(error); };
    const first = register(() => firstHits++, finish);
    const second = register(() => secondHits++, finish);
    await runNative('sequence', 2);
    await first();
    reset();
    await runNative('sequence', 2);
    await second();
    expect(firstHits).toBe(2);
    expect(secondHits).toBe(4);
    expect(errors).toEqual([]);
  });

  test('concurrent hits finish before repeated removal resolves', async () => {
    const inputs = [], errors = [];
    let finished = 0;
    let api, factory;
    Java.performNow(() => {
      api = backend();
      factory = Java.ClassFactory.get(Java.use(className).class.getClassLoader());
    });
    const remove = register(hit => inputs.push(readVariable(api, hit, 'input', factory)), (_hit, error) => {
      finished++;
      if (error) errors.push(error);
    });
    const state = await runNative('concurrent', 5);
    await Promise.all([remove(), remove()]);
    expect(inputs.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(finished).toBe(20);
    expect(state.tail).toBe(20);
    expect(errors).toEqual([]);
    reset();
    expect((await runNative()).values).toEqual(['12']);
    await remove();
    expect(finished).toBe(20);
  });

  test('a source breakpoint binds when its class loads and catches the first execution', async () => {
    const workerClass = className + '$LateWorker';
    const loaded = () => Java.enumerateLoadedClassesSync().includes(workerClass);
    expect(loaded()).toBe(false);
    let hits = 0;
    const errors = [];
    const breakpoint = registerSource('BP_LATE_WORKER', () => hits++, (_hit, error) => errors.push(error));
    expect(breakpoint.getLocationResult().location).toEqual({ status: 'waiting', method: null });
    expect(loaded()).toBe(false);

    const worker = Java.use(workerClass).$new();
    worker.start();
    const deadline = Date.now() + 15000;
    while (worker.isAlive() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 20));
    expect(worker.isAlive()).toBe(false);
    expect(worker.result.value).toBe(42);
    const { location } = breakpoint.getLocationResult();
    expect(location.status).toBe('bound');
    expect(location.method).toMatch(/LateWorker;\.run\(\)V$/);
    expect(hits).toBe(1);
    expect(errors).toEqual([0]);
  });

  test('an ambiguous source line reports its error and permits a later valid breakpoint', async () => {
    const failed = registerSource('BP_AMBIGUOUS', () => {}, () => {});
    const error = failed.getLocationResult().error;
    expect(error).toMatch(/Source line matches multiple methods/);
    await failed.remove();
    expect(failed.getLocationResult().error).toBe(error);
    let hits = 0;
    const remove = register(() => hits++, (_hit, error) => check(error, 'Finish test breakpoint'));
    expect((await runNative()).values).toEqual(['12']);
    await remove();
    expect(hits).toBe(1);
  });
});
