import { PROTOCOL_VERSION } from '../../src/backend.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { getGadgetDevice } from '../../src/server/sessions/gadget.js';
import { androidDevices, iosDevices, resolveDevice, selectDevice } from '../../src/server/sessions/devices.js';
import { handleRequest } from '../../src/server/transport/dispatch.js';
import { params } from '../../src/cli/session/connect.js';

test('device selection accepts a single online serial and reports offline or ambiguous devices', async () => {
  assert.deepEqual(params({ platform: 'android', app: 'demo' }), { platform: 'android', appId: 'demo' });
  const devices = androidDevices('List of devices attached\r\n10.0.0.2:5555 device model:Phone\r\nb offline\nc unauthorized\n');
  assert.equal(selectDevice(devices, 'android').id, '10.0.0.2:5555');
  assert.throws(() => selectDevice(devices.slice(1), 'android'), /unauthorized/);
  assert.throws(() => selectDevice([], 'android'), { code: 'DEVICE_UNAVAILABLE' });
  devices.push(...androidDevices('emulator-5554 device model:Pixel'));
  const commands = new Map([['session.connect', () => selectDevice(devices, 'android')]]);
  const { error } = await handleRequest({ id: '1', protocolVersion: PROTOCOL_VERSION, method: 'session.connect' }, commands);
  assert.equal(error.code, 'MULTIPLE_DEVICES');
  assert.deepEqual(error.devices, [{ id: '10.0.0.2:5555', name: 'Phone' }, { id: 'emulator-5554', name: 'Pixel' }]);
});

test('iOS selects only by UDID and counts only booted iOS simulators once', () => {
  const devices = iosDevices([
    { identifier: 'core', properties: {
      hardware: { platform: 'iOS', reality: 'physical', udid: 'phone' }, connection: { state: 'connected' },
    } },
    { hardwareProperties: { platform: 'iOS', udid: 'old' }, connectionProperties: { tunnelState: 'connected' } },
    { hardwareProperties: { platform: 'iOS', udid: 'gone' }, connectionProperties: { tunnelState: 'unavailable' } },
    { properties: { hardware: { platform: 'iOS', reality: 'simulated', udid: 'sim' }, connection: { state: 'connected' } } },
  ], {
    'com.apple.CoreSimulator.SimRuntime.iOS-27': [{ udid: 'sim', state: 'Booted' }, { udid: 'off', state: 'Shutdown' }],
    'com.apple.CoreSimulator.SimRuntime.watchOS-27': [{ udid: 'watch', state: 'Booted' }],
  });
  assert.equal(devices.find(d => d.id === 'sim').simulator, true);
  assert.deepEqual(devices.filter(d => d.available).map(d => d.id), ['phone', 'old', 'sim']);
});

test('App and Runner select independent Frida control endpoints on the same phone', async () => {
  const target = { deviceId: 'phone' };
  const manager = () => ({
    async getDeviceById(id, timeout) {
      assert.equal(id, target.deviceId);
      assert.equal(timeout, 5000);
      return { overrideOption(key, value) { this[key] = value; } };
    },
  });
  const app = await getGadgetDevice(manager(), target, 8484);
  const runner = await getGadgetDevice(manager(), target, 8485);
  assert.equal(app['control-endpoint'], 'tcp:8484');
  assert.equal(runner['control-endpoint'], 'tcp:8485');
});

test('iOS simulators use the Gadget listener on the Mac', async () => {
  const manager = { addRemoteDevice: address => address };
  for (const port of [8484, 8485]) {
    assert.equal(await getGadgetDevice(manager, { simulator: true }, port), '127.0.0.1:' + port);
  }
});

test('Android device selection only calls adb when the serial is omitted', async () => {
  const commands = [];
  const run = async (_, args) => {
    commands.push(args);
    return { stdout: 'serial123 device\n' };
  };
  const target = { platform: 'android', deviceId: 'serial123' };
  assert.equal((await resolveDevice(target, run)).id, target.deviceId);
  assert.deepEqual(commands, []);
  assert.equal((await resolveDevice({ platform: 'android' }, run)).id, target.deviceId);
  assert.deepEqual(commands, [['devices', '-l']]);
  await assert.rejects(resolveDevice({ platform: 'android' }, async () => ({ stdout: 'serial123 offline' })),
    { code: 'DEVICE_UNAVAILABLE' });
});

test('explicit iOS UDIDs only query simctl for an exact simulator match', async () => {
  const resolve = (deviceId, entries) => resolveDevice({ platform: 'ios', deviceId }, async (cmd, args) => {
    assert.equal(cmd, 'xcrun');
    assert.deepEqual(args, ['simctl', 'list', 'devices', deviceId, '-j']);
    return { stdout: JSON.stringify({ devices: { 'com.apple.CoreSimulator.SimRuntime.iOS-27': entries } }) };
  });
  const sim = { udid: 'sim', state: 'Booted' };
  assert.deepEqual(await resolve('phone', []), { id: 'phone', simulator: false });
  assert.deepEqual(await resolve('sim', [sim]), { id: 'sim', simulator: true });
  assert.equal((await resolve('other', [sim])).simulator, false);
  for (const entry of [{ ...sim, state: 'Shutdown' }, { ...sim, isAvailable: false }]) {
    await assert.rejects(resolve('sim', [entry]), { code: 'DEVICE_UNAVAILABLE' });
  }
  await assert.rejects(resolveDevice({ platform: 'ios', deviceId: 'sim' }, async () => {
    throw new Error('simctl timeout');
  }), /simctl timeout/);
});

test('automatic iOS selection combines connected phones and booted simulators', async () => {
  const run = async (_, args) => {
    if (args[0] === 'simctl') {
      assert.deepEqual(args, ['simctl', 'list', 'devices', 'booted', '-j']);
      return { stdout: JSON.stringify({ devices: {
        'com.apple.CoreSimulator.SimRuntime.iOS-27': [{ udid: 'sim', state: 'Booted' }],
      } }) };
    }
    assert.deepEqual(args.slice(0, -1), ['devicectl', 'list', 'devices', '--json-output']);
    await writeFile(args.at(-1), JSON.stringify({ result: { devices: [{
      hardwareProperties: { platform: 'iOS', udid: 'phone' },
      connectionProperties: { tunnelState: 'connected' },
    }] } }));
  };
  await assert.rejects(resolveDevice({ platform: 'ios' }, run), error => {
    assert.equal(error.code, 'MULTIPLE_DEVICES');
    assert.deepEqual(error.devices.map(d => d.id), ['phone', 'sim']);
    return true;
  });
});
