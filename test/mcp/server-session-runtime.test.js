import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule, loadSession } from './helpers/server-modules.js';

const target = {
  platform: 'android', deviceId: 'device', appId: 'example.app',
};

function signal() {
  const listeners = [];
  return {
    connect(listener) { listeners.push(listener); },
    emit(...args) { for (const listener of listeners) listener(...args); },
  };
}

async function fixture({ platform = 'android', overrides = {} } = {}) {
  const order = [];
  const messages = [];
  const script = {
    destroyed: signal(), message: signal(), isDestroyed: false,
    async load() { order.push('load'); },
    exports: { async runtimeStatus() { return { available: true, platform, appId: target.appId }; } },
    post(message) { messages.push(message); },
    async unload() { order.push('unload'); this.isDestroyed = true; this.destroyed.emit(); },
  };
  const fridaSession = {
    detached: signal(), isDetached: () => false,
    async createScript(source, options) {
      assert.equal(typeof source, 'string');
      assert.equal(options.name, `meu-${platform}-sdk`);
      order.push('createScript');
      return script;
    },
    async detach() { order.push('detach'); this.detached.emit('application-requested'); },
  };
  const deviceManager = {
    async getDeviceById(id) {
      assert.equal(id, target.deviceId);
      return {
        overrideOption(key, value) {
          assert.equal(key, 'control-endpoint');
          order.push(value);
        },
        async attach(name) {
          assert.equal(name, 'Gadget');
          order.push('attach');
          return fridaSession;
        },
      };
    },
    async close() { order.push('deviceManager.close'); },
  };
  const { Session } = await loadSession(deviceManager, overrides);
  return { session: new Session({ ...target, platform }), script, fridaSession, order, messages };
}

test('Session owns Frida initialization, exposes itself to run, and closes resources once', async () => {
  const { session, script, order } = await fixture();
  let disconnected = 0;
  await session.open(() => { disconnected++; });
  assert.equal(session.sdkScript, script);
  assert.equal(await session.run(current => current), session);
  assert.deepEqual(order, ['tcp:8484', 'attach', 'createScript', 'load']);
  const closing = session.close();
  assert.equal(session.close(), closing);
  await closing;
  await session.close();
  assert.equal(disconnected, 0);
  assert.equal(session.state, 'closed');
  assert.deepEqual(order.slice(4), ['unload', 'detach', 'deviceManager.close']);
});

test('a failed detach is reported and can be retried', async context => {
  const logs = [];
  context.mock.method(console, 'error', line => logs.push(line));
  const { session, fridaSession } = await fixture();
  await session.open(() => {});
  const detach = fridaSession.detach;
  fridaSession.detach = async () => { throw new Error('detach failed'); };
  await assert.rejects(session.close(), { code: 'CLEANUP_FAILED' });
  assert.ok(logs.some(line => line.includes('detach failed')));
  fridaSession.detach = detach;
  await session.close();
  assert.equal(session.state, 'closed');
});

test('SDK destruction invalidates Session and rejects pending operations', async () => {
  const { session, script } = await fixture();
  let disconnected = 0;
  await session.open(() => { disconnected++; });
  const pending = session.run(() => new Promise(() => {}));
  const rejected = assert.rejects(pending, { code: 'SESSION_DISCONNECTED' });
  script.isDestroyed = true;
  script.destroyed.emit();
  script.destroyed.emit();
  await rejected;
  assert.equal(disconnected, 1);
  assert.equal(session.state, 'closing');
  await session.close();
});

test('initialization validates target identity and partial resources can be released', async () => {
  const { session, script, order } = await fixture();
  script.exports.runtimeStatus = async () => ({ available: true, platform: 'android', appId: 'wrong.app' });
  await assert.rejects(session.open(() => {}), { code: 'RUNTIME_MISMATCH' });
  await session.close();
  assert.deepEqual(order.slice(-3), ['unload', 'detach', 'deviceManager.close']);
  const partial = await fixture();
  partial.fridaSession.createScript = async () => { throw new Error('createScript failed'); };
  await assert.rejects(partial.session.open(() => {}), /createScript failed/);
  await partial.session.close();
  assert.deepEqual(partial.order, ['tcp:8484', 'attach', 'detach', 'deviceManager.close']);
});

test('unconfigured host requests receive an explicit failure response', async () => {
  const { session, script, messages } = await fixture();
  await session.open(() => {});
  script.message.emit({ type: 'send', payload: {
    source: 'mobile-easy-use', channel: 'controller.request',
    payload: { requestId: 'one', action: 'tap' },
  } });
  assert.equal(messages[0].type, 'mobile-easy-use.controller.response.one');
  assert.equal(messages[0].payload.ok, false);
  assert.match(messages[0].payload.responsePayload.error.message, /Host action is not configured: tap/);
  await session.close();
});

// 宿主并发初始化的失败时序；Runner 释放由 server/runtime 验证，重连后的输入由 drive/background.lifecycle 验证。
for (const failedBranch of ['app', 'runner']) {
  test(`iOS ${failedBranch} failure waits for the other startup branch before cleanup`, async () => {
    let finishOther;
    const other = new Promise(resolve => { finishOther = resolve; });
    let runnerClosed = false;
    const failure = new Error(`${failedBranch} failed`);
    const { session, order } = await fixture({ platform: 'ios', overrides: {
      '../ios/loader/index.js': { loadIOSRuntime: async () => {
        if (failedBranch === 'app') throw failure;
        await other;
      } },
      '../ios/runner/index.js': { IOSRunner: class {
        async open() {
          if (failedBranch === 'runner') throw failure;
          await other;
          assert.equal(runnerClosed, false);
        }
        async bind() { assert.fail('must not bind after startup failure'); }
        async close() { runnerClosed = true; }
      } },
    } });
    let completed = false;
    const opening = session.open(() => {}).finally(() => { completed = true; });
    const rejected = assert.rejects(opening, error => error === failure);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(completed, false);
    assert.equal(runnerClosed, false);
    finishOther();
    await rejected;
    await session.close();
    assert.equal(runnerClosed, true);
    if (failedBranch === 'runner') assert.deepEqual(order.slice(-3), ['unload', 'detach', 'deviceManager.close']);
  });
}

test('iOS preserves both startup failures even when the device is unavailable', async () => {
  const appError = new Error('Loader failed');
  const runnerError = Object.assign(new Error('Unknown device'), { code: 'DEVICE_UNAVAILABLE' });
  const { session } = await fixture({ platform: 'ios', overrides: {
    '../ios/loader/index.js': { loadIOSRuntime: async () => { throw appError; } },
    '../ios/runner/index.js': { IOSRunner: class {
      async open() { throw runnerError; }
      async close() {}
    } },
  } });
  await assert.rejects(session.open(() => {}), error => {
    assert.ok(error instanceof AggregateError);
    assert.deepEqual(error.errors, [appError, runnerError]);
    return true;
  });
  await session.close();
});

test('device lookup failure releases the private manager before a new session', async () => {
  let closed = 0;
  const { Session } = await loadSession({
    async getDeviceById() { throw new Error('offline'); },
    async close() { closed++; },
  });
  const session = new Session(target);
  await assert.rejects(session.open(() => {}), {
    code: 'DEVICE_UNAVAILABLE', message: 'Frida cannot reach device: offline',
  });
  await session.close();
  assert.equal(closed, 1);
});

test('missing Android instrumentation points to app integration help', async () => {
  const { prepareAndroidApp } = await loadModule('../../../src/server/android/app.js', {
    'node:child_process': { execFile(command, args, options, done) {
      done(null, { stdout: args.includes('packages') ? 'package:example.app' : '' });
    } },
  });
  await assert.rejects(prepareAndroidApp(target), /Missing MEU instrumentation in example\.app\.[\s\S]*meu integrate --help/);
});

test('App transport failure preserves the Frida cause and suggests checking integration', async () => {
  const cause = new Error('Connection refused');
  const { session } = await fixture({ overrides: {
    './gadget.js': { getGadgetDevice: async () => ({ attach: async () => { throw cause; } }) },
  } });
  await assert.rejects(session.open(() => {}), {
    code: 'TRANSPORT_FAILED', cause, message: /Connection refused[\s\S]*meu integrate --help/,
  });
  await session.close();
});

test('iOS loader suggests integration help for missing images and Runtime failures only', async () => {
  for (const [stderr, expected] of [
    ['MobileEasyUse simulator image is missing: /App/Frameworks/MobileEasyUse.dylib', true],
    ['MobileEasyUse simulator Runtime did not listen on port 8484 within 90 seconds.', true],
    ['Starting LLDB...\nerror: direct dlopen returned a null image handle', true],
    ['error: direct dlopen failed: invalid signature', true],
    ['Device App process 42 exited before LLDB attach.', false],
    ['Developer Disk Image services are unavailable', false],
  ]) {
    const cause = Object.assign(new Error('loader failed'), { stderr });
    const { loadIOSRuntime } = await loadModule('../../../src/server/ios/loader/index.js', {
      'node:child_process': { execFile(command, args, options, done) { done(cause); } },
    });
    await assert.rejects(loadIOSRuntime({ ...target, platform: 'ios' }), error => {
      assert.equal(error.code, 'RUNTIME_LOAD_FAILED');
      assert.equal(error.cause, cause);
      assert.equal(error.message.includes('meu integrate --help'), expected, stderr);
      return true;
    });
  }
});
