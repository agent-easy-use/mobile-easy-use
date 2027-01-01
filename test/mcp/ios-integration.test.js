import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/server-modules.js';

const target = { deviceId: 'UDID', appId: 'com.example.demo' };
const app = '/Applications/Test App.app';
const root = 'file:///private/Apps/Demo.app/';
const loaded = { ok: true, pid: 42, loadState: 'loaded', detachState: 'detached' };

// Mock only external tools. Keep argument construction, output parsing and validation in the loader.
async function fixture({
  apps = [{ url: root }], processes = [{ processIdentifier: 42, executable: root + 'Demo' }],
  executable = app + '/Test App', result = loaded, failure, missing,
} = {}) {
  const calls = [];
  const { loadIOSRuntime } = await loadModule('../../../src/server/ios/loader/index.js', {
    '../../log.js': { log() {} },
    'node:fs/promises': {
      async stat(path) { return { isFile: () => !path.endsWith(missing ?? '/absent') }; },
    },
    'node:child_process': {
      execFile(command, args, options, done) {
        if (!done) { done = options; options = {}; }
        calls.push({ command, args, env: options.env });
        const tool = command === 'xcrun' ? args[0] : command;
        let stdout;
        switch (tool) {
          case 'devicectl': {
            const kind = args[3];
            if (kind === failure) return done(Object.assign(new Error(kind + ' failed'), { code: 17 }));
            assert.equal(args[args.indexOf('--json-output') + 1], '-');
            assert.equal(args[args.indexOf('--device') + 1], target.deviceId);
            if (kind === 'apps') {
              assert.deepEqual(args.slice(-2), ['--bundle-id', target.appId]);
              stdout = JSON.stringify({ result: { apps } });
            } else {
              assert.equal(kind, 'processes');
              assert.deepEqual(args.slice(-2), ['--filter', 'processIdentifier == 42']);
              stdout = JSON.stringify({ result: { runningProcesses: processes } });
            }
            break;
          }
          case 'simctl':
            assert.deepEqual(args, ['simctl', 'get_app_container', target.deviceId, target.appId, 'app']);
            stdout = app;
            break;
          case 'plutil': stdout = 'Test App'; break;
          case 'ps':
            if (!executable) return done(Object.assign(new Error('ps failed'), { code: 1 }));
            stdout = executable;
            break;
          case 'lldb': stdout = '/Xcode Python'; break;
          case 'python3': stdout = 'LLDB diagnostics\n' + (typeof result === 'string' ? result : JSON.stringify(result)); break;
          default: throw new Error('Unexpected command ' + tool);
        }
        done(null, { stdout: stdout + '\n' });
      },
    },
  });
  return { calls, loadIOSRuntime };
}

for (const simulator of [false, true]) {
  test('load the verified XCTest PID directly through LLDB on ' + (simulator ? 'simulator' : 'device'), async () => {
    const { calls, loadIOSRuntime } = await fixture({ result: { ...loaded, loadState: simulator ? 'already-loaded' : 'loaded' } });
    await loadIOSRuntime({ ...target, simulator }, 42);
    const { command, args, env } = calls.at(-1);
    assert.equal(command, 'xcrun');
    assert.equal(args[0], 'python3');
    assert.match(args[1], /run_lldb\.py$/);
    const attach = args.indexOf(simulator ? 'process attach --pid 42' : 'device process attach -p 42');
    assert.ok(attach >= 0);
    const serialLoad = args.indexOf('settings set target.parallel-module-load false');
    if (simulator) assert.equal(serialLoad, -1);
    else assert.ok(serialLoad >= 0 && serialLoad < attach);
    if (!simulator) assert.ok(args.includes('device select "UDID"'));
    assert.equal(args.at(-1), 'mobile-easy-use-load');
    assert.equal(env.MOBILE_EASY_USE_LLDB_PID, '42');
    assert.equal(env.MOBILE_EASY_USE_LLDB_MODE, simulator ? 'simulator' : 'device');
    assert.equal(env.MOBILE_EASY_USE_LLDB_TARGET, target.deviceId);
    assert.equal(env.MOBILE_EASY_USE_LLDB_TIMEOUT, '90');
    assert.ok(env.PYTHONPATH.startsWith('/Xcode Python'));
  });
}

test('validate the host PID before calling any tools', async () => {
  const { calls, loadIOSRuntime } = await fixture();
  for (const pid of [undefined, 0, -1, 1.5, '42']) {
    await assert.rejects(loadIOSRuntime(target, pid), /Invalid XCTest host PID/);
  }
  assert.equal(calls.length, 0);
});

test('reject a missing, replaced or extension process before LLDB attach', async () => {
  for (const options of [
    { apps: [] }, { processes: [] },
    { processes: [{ processIdentifier: 99, executable: root + 'Demo' }] },
    { processes: [{ processIdentifier: 42, executable: root + 'PlugIns/Share.appex/Share' }] },
    { processes: [{ processIdentifier: 42, executable: root.replace('Demo', 'Other') + 'Demo' }] },
    { executable: null }, { executable: app + '/Another App' },
  ]) {
    const { calls, loadIOSRuntime } = await fixture(options);
    await assert.rejects(loadIOSRuntime({ ...target, simulator: 'executable' in options }, 42), /no longer running/);
    assert.ok(!calls.some(({ args }) => args.includes('lldb')));
  }
});

test('a missing simulator library points to integration help', async () => {
  for (const missing of ['MobileEasyUse.dylib', 'MobileEasyUseRuntime.dylib']) {
    const { loadIOSRuntime } = await fixture({ missing });
    await assert.rejects(loadIOSRuntime({ ...target, simulator: true }, 42), /image is missing:[\s\S]*meu integrate --help/);
  }
});

test('preserve CoreDevice errors from either query', async () => {
  for (const failure of ['apps', 'processes']) {
    const { loadIOSRuntime } = await fixture({ failure });
    await assert.rejects(loadIOSRuntime(target, 42), error => {
      assert.equal(error.code, 'RUNTIME_LOAD_FAILED');
      assert.equal(error.cause.code, 17);
      assert.match(error.message, new RegExp(failure + ' failed'));
      return true;
    });
  }
});

test('reject missing, malformed, failed, mismatched and still-attached LLDB results', async () => {
  for (const result of ['', '{bad', { ...loaded, pid: 43 }, { ...loaded, ok: false },
    { ...loaded, loadState: 'absent' }, { ...loaded, detachState: 'attached' }]) {
    const { loadIOSRuntime } = await fixture({ result });
    await assert.rejects(loadIOSRuntime(target, 42), { code: 'RUNTIME_LOAD_FAILED' });
  }
});
