import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from '../mcp/helpers/server-modules.js';

async function fixture(t) {
  let pins = 0;
  globalThis.Script = { pin() { pins++; }, unpin() { pins--; } };
  t.after(() => { delete globalThis.Script; });
  const submitted = [];
  const records = [];
  let retains = 0;
  const sender = {
    retain() { retains++; return this; },
    release() { retains--; },
    synthesizeEvent_completion_(event, block) {
      submitted.push({ event, complete: () => block.implementation(true, { isNull: () => true }) });
    },
  };
  class Path {
    initForTextInput() { return this; }
    typeText_atOffset_typingSpeed_shouldRedact_(text) { this.input = text; }
    release() {}
  }
  class Record {
    constructor() { records.push(this); }
    initWithName_interfaceOrientation_() { return this; }
    addPointerEventPath_(path) { this.input = path.input; }
    release() { this.released = true; }
  }
  const app = { applicationState: () => 0, state: () => 4, interfaceOrientation: () => 1, release() {} };
  const ObjC = {
    classes: {
      UIApplication: { sharedApplication: () => app },
      XCUIApplication: { alloc: () => ({ initWithBundleIdentifier_: () => app }) },
      NSBundle: { mainBundle: () => ({ bundleIdentifier: () => 'demo' }) },
      XCUIDevice: { sharedDevice: () => ({ eventSynthesizer: () => sender }) },
      XCPointerEventPath: { alloc: () => new Path() },
      XCSynthesizedEventRecord: { alloc: () => new Record() },
    },
    Block: class { constructor(options) { this.implementation = options.implementation; } },
  };
  const targets = await loadModule('../../../sdk/ios/drive/input/input-target.js', {
    'frida-objc-bridge': { default: ObjC },
    '../../element/target.js': { resolveView() { assert.fail('unexpected view lookup'); } },
  });
  const { synthesize } = await loadModule('../../../sdk/ios/drive/input/events.js', {
    'frida-objc-bridge': { default: ObjC },
    '../../common/main-thread.js': { runOnMainThread: work => Promise.resolve().then(work) },
    './input-target.js': targets,
  });
  const input = (text, expiresAt = Date.now() + 10000) =>
    synthesize({ action: 'input', orientation: 1, text }, expiresAt);
  return { input, targets, app, sender, submitted, records, pins: () => pins, retains: () => retains };
}

const tick = () => new Promise(resolve => setImmediate(resolve));

test('native completion releases the record and its script pin exactly once', async t => {
  const { input, submitted, pins } = await fixture(t);
  const result = input('中文🙂');
  await tick();
  assert.equal(submitted[0].event.input, '中文🙂');
  assert.equal(pins(), 1);
  submitted[0].complete();
  await result;
  assert.equal(pins(), 0);
  assert.ok(submitted[0].event.released);
});

test('a rejected preflight does not leave a script pin behind', async t => {
  const { input, app, submitted, pins } = await fixture(t);
  app.state = () => 2;
  await assert.rejects(input('hello'), { code: 'TARGET_NOT_FOREGROUND' });
  assert.equal(submitted.length, 0);
  assert.equal(pins(), 0);
});

test('a timeout rejects the request but leaves its native callback alive until completion', async t => {
  const { input, submitted, pins } = await fixture(t);
  let expire;
  t.mock.method(globalThis, 'setTimeout', fn => { expire = fn; });
  const result = input('hello');
  await tick();
  expire();
  await assert.rejects(result, { code: 'SYNTHESIS_UNCERTAIN' });
  assert.equal(pins(), 1);
  assert.ok(!submitted[0].event.released);
  submitted[0].complete();
  submitted[0].complete();
  await tick();
  assert.equal(pins(), 0);
  assert.ok(submitted[0].event.released);
  await assert.rejects(input('retry'), { code: 'SYNTHESIS_UNCERTAIN' });
});

test('a concurrent submission cannot replace the pending callback', async t => {
  const { input, submitted, pins, retains } = await fixture(t);
  const first = input('first');
  await assert.rejects(input('second'), { code: 'INPUT_BUSY' });
  assert.equal(submitted.length, 1);
  assert.equal(pins(), 1);
  assert.equal(retains(), 1);
  submitted[0].complete();
  await first;
  assert.equal(pins(), 0);
  assert.equal(retains(), 0);
  const next = input('next');
  await tick();
  submitted[1].complete();
  await next;
});

test('expiry during preparation releases the record without submitting it', async t => {
  const { input, submitted, records, pins, retains } = await fixture(t);
  t.mock.method(Date, 'now', () => records.length ? 101 : 100);
  await assert.rejects(input('expired', 101), { code: 'INPUT_TIMEOUT' });
  assert.equal(submitted.length, 0);
  assert.ok(records[0].released);
  assert.equal(pins(), 0);
  assert.equal(retains(), 0);
});

test('a failure before native submission releases the sender and event', async t => {
  const { input, submitted, records, retains } = await fixture(t);
  t.mock.method(Script, 'pin', () => { throw new Error('pin failed'); });
  await assert.rejects(input('hello'), /pin failed/);
  assert.equal(submitted.length, 0);
  assert.ok(records[0].released);
  assert.equal(retains(), 0);
});

test('an invocation error with a late callback leaves input uncertain', async t => {
  const { input, sender, submitted, pins, retains } = await fixture(t);
  const submit = sender.synthesizeEvent_completion_;
  sender.synthesizeEvent_completion_ = (...args) => {
    submit(...args);
    throw new Error('invocation interrupted');
  };
  await assert.rejects(input('hello'), { code: 'SYNTHESIS_UNCERTAIN' });
  assert.equal(pins(), 1);
  submitted[0].complete();
  await tick();
  assert.equal(pins(), 0);
  assert.equal(retains(), 0);
  await assert.rejects(input('retry'), { code: 'SYNTHESIS_UNCERTAIN' });
});

test('inactive UIKit rejects input before lookup and before native submission', async t => {
  const { targets, app, input, records } = await fixture(t);
  let reads = 0;
  app.applicationState = () => ++reads <= 2 ? 1 : 0;
  assert.throws(() => targets.prepareInputCommand('click', 'target'), { code: 'TARGET_INACTIVE' });
  await assert.rejects(input('hello'), { code: 'TARGET_INACTIVE' });
  assert.equal(reads, 2);
  assert.equal(records.length, 0);
});
