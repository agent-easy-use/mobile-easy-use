import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { loadModule } from './helpers/server-modules.js';

const target = { deviceId: 'phone', appId: 'demo', key: 'phone/demo' };

async function fixture(t, startupError) {
  const children = [];
  let activePid;
  const hosts = await loadModule('../../../src/server/ios/xctest.js', {
    'node:child_process': {
      execFile(command, args, options, callback) {
        const result = { process: { processIdentifier: activePid } };
        callback(null, { stdout: JSON.stringify({ result }) });
      },
      spawn(command, args, { cwd }) {
        assert.equal(command, 'xcodebuild');
        assert.ok(existsSync(join(cwd, 'MEU.xctestrun')));
        const child = Object.assign(new EventEmitter(), {
          stdout: new EventEmitter(), stderr: new EventEmitter(), cwd, exitCode: null, signalCode: null,
          kill(signal) { this.signalCode = signal; this.emit('close'); },
        });
        children.push(child);
        activePid = 100 + children.length;
        queueMicrotask(() => {
          if (startupError) {
            child.stderr.emit('data', startupError);
            child.emit('close', 65);
            return;
          }
          child.stderr.emit('data', 'MEU_XCTEST_READY pid=1');
          child.stderr.emit('data', String(activePid).slice(1) + '\n');
        });
        return child;
      },
    },
    './loader/index.js': {
      async loadIOSRuntime({ appId }, pid) {
        assert.equal(pid, activePid);
        if (appId === 'broken') throw new Error('loader failed');
      },
    },
  });
  t.after(hosts.stopHosts);
  return { ...hosts, children };
}

test('XCTest survives reconnect, exits on app switch and is cleaned up on shutdown', async t => {
  const { startHost, stopHosts, children } = await fixture(t);
  const first = await startHost(target);
  assert.equal(await startHost(target), first);
  assert.equal(children.length, 1);
  const next = await startHost({ ...target, appId: 'other', key: 'phone/other' });
  assert.notEqual(first.pid, next.pid);
  assert.equal(existsSync(first.child.cwd), false);
  await stopHosts();
  assert.equal(existsSync(next.child.cwd), false);
});

test('a crashed host is replaced and a failed initialization leaves no test process', async t => {
  const { startHost, children } = await fixture(t);
  const host = await startHost(target);
  host.child.kill('SIGKILL');
  await host.exited;
  assert.notEqual((await startHost(target)).pid, host.pid);
  await assert.rejects(startHost({ ...target, appId: 'broken', key: 'phone/broken' }), {
    code: 'XCTEST_START_FAILED', message: /loader failed/,
  });
  assert.equal(children.at(-1).signalCode, 'SIGTERM');
  assert.equal(existsSync(children.at(-1).cwd), false);
});

test('an unrelated XCTest timeout does not suggest enabling UI automation', async t => {
  const { startHost } = await fixture(t, 'Timed out waiting for the test runner.');
  await assert.rejects(startHost(target), error => {
    assert.equal(error.code, 'XCTEST_START_FAILED');
    assert.doesNotMatch(error.message, /Enable UI Automation/);
    return true;
  });
});

test('automation timeout gives device settings instead of integration advice', async t => {
  const { startHost } = await fixture(t, 'Underlying Error: Timed out while enabling automation mode.');
  await assert.rejects(startHost(target), error => {
    assert.equal(error.code, 'XCTEST_START_FAILED');
    assert.match(error.message, /Enable UI Automation.*Settings > Developer/);
    assert.doesNotMatch(error.message, /meu integrate/);
    return true;
  });
});
