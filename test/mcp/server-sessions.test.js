import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { loadSession, loadSessions } from './helpers/server-modules.js';

const target = { platform: 'android', deviceId: 'device-1', appId: 'example.app' };
const secondTarget = { ...target, appId: 'other.app', deviceId: 'device-2' };

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((ready, fail) => { resolve = ready; reject = fail; });
  return { promise, resolve, reject };
}

async function fixture(context, hooks = {}) {
  const connections = [];
  const errors = [];
  context.mock.method(console, 'error', error => { if (error instanceof Error) errors.push(error); });
  const manager = await loadSessions(target => {
    const connection = {
      target, opens: 0, checks: 0, closes: 0,
      async open(onDisconnect) {
        this.disconnect = onDisconnect;
        this.opens++;
        await hooks.open?.(this);
      },
      async check() { this.checks++; await hooks.check?.(this); },
      async close() { this.closes++; await hooks.close?.(this); },
    };
    connections.push(connection);
    return connection;
  });
  return { manager, connections, errors };
}

test('short IDs handle collisions, wrap around and stay reserved after close', async () => {
  const { Session } = await loadSession(undefined, {
    'node:crypto': { randomInt: max => max - 1, randomUUID: () => 'artifacts' },
  });
  const first = new Session(target);
  assert.equal(first.id, 's-zzzz');
  assert.equal(new Session(secondTarget).id, 's-0000');
  await first.close();
  assert.equal(new Session(target).id, 's-0001');
});

test('close validates its own parameters before looking up a session', async context => {
  const { manager } = await fixture(context);
  for (const params of [{ sessionId: '' }, { sessionId: ' ' }, { sessionId: 42 }]) {
    await assert.rejects(manager.close(params), { code: 'INVALID_REQUEST' });
  }
  assert.equal(await manager.close({ sessionId: 'missing' }), false);
  await manager.shutdown();
});

test('close without an ID is idempotent and rejects ambiguous or pending sessions', async context => {
  const gate = deferred();
  const { manager } = await fixture(context, { open: () => gate.promise });
  assert.equal(await manager.close(), false);
  const pending = manager.connect(target);
  await nextTurn();
  await assert.rejects(manager.close(), { code: 'SESSION_CONNECTING' });
  gate.resolve();
  const first = await pending;
  await manager.connect(secondTarget);
  await assert.rejects(manager.close({}), { code: 'SESSION_REQUIRED' });
  assert.equal(manager.listSessions().length, 2);
  assert.equal(await manager.close({ sessionId: first.sessionId }), true);
  assert.equal(await manager.close(), true);
  assert.deepEqual(manager.listSessions(), []);
  await manager.shutdown();
});

test('same target shares one connection and concurrent connects join initialization', async context => {
  const gate = deferred();
  const { manager, connections } = await fixture(context, { open: () => gate.promise });
  const first = manager.connect(target);
  const second = manager.connect(target);
  await nextTurn();
  assert.equal(manager.listSessions()[0].state, 'connecting');
  await assert.rejects(manager.run(undefined, () => {}), { code: 'SESSION_REQUIRED' });
  assert.equal(manager.listSessions()[0].sessionId, undefined);
  gate.resolve();
  const [created, joined] = await Promise.all([first, second]);
  assert.match(created.sessionId, /^s-[a-z0-9]{4}$/);
  assert.equal(created.sessionId, joined.sessionId);
  assert.equal(created.reused, false);
  assert.equal(joined.reused, true);
  assert.equal((await manager.connect(target)).sessionId, created.sessionId);
  assert.equal(connections.length, 1);
  assert.equal(connections[0].opens, 1);
  assert.equal(connections[0].checks, 0);
  await manager.shutdown();
});

test('different targets initialize and execute independently', async context => {
  const gate = deferred();
  const { manager, connections } = await fixture(context, { open: () => gate.promise });
  const first = manager.connect(target);
  const second = manager.connect(secondTarget);
  await nextTurn();
  assert.equal(connections.length, 2);
  assert.equal(connections.every(connection => connection.opens === 1), true);
  gate.resolve();
  const [left, right] = await Promise.all([first, second]);
  const operation = deferred();
  const pending = manager.run(left.sessionId, () => operation.promise);
  assert.equal(await manager.run(right.sessionId, () => 42), 42);
  operation.resolve(7);
  assert.equal(await pending, 7);
  await manager.shutdown();
});

test('target configuration and device reservations are checked while connecting', async context => {
  const gate = deferred();
  const { manager } = await fixture(context, { open: () => gate.promise });
  const pending = manager.connect(target);
  await assert.rejects(manager.connect({ ...target, endpoint: { port: 30000 } }), { code: 'INVALID_TARGET' });
  await assert.rejects(manager.connect({ ...target, appId: 'other.app' }), { code: 'TARGET_CONFLICT' });
  gate.resolve();
  await pending;
  await manager.shutdown();
});

test('session selection is exact and busy sessions still count towards ambiguity', async context => {
  const { manager } = await fixture(context);
  await assert.rejects(manager.run(undefined, () => {}), { code: 'SESSION_REQUIRED' });
  const first = await manager.connect(target);
  assert.equal(await manager.run(undefined, connection => connection.target.appId), target.appId);
  await assert.rejects(manager.run('unknown', () => {}), { code: 'SESSION_NOT_FOUND' });
  const gate = deferred();
  const pending = manager.run(first.sessionId, () => gate.promise);
  await assert.rejects(manager.run(undefined, () => {}), { code: 'SESSION_BUSY' });
  assert.equal((await manager.connect(target)).sessionId, first.sessionId);
  await assert.rejects(manager.close({ sessionId: first.sessionId }), { code: 'SESSION_BUSY' });
  const second = await manager.connect(secondTarget);
  await assert.rejects(manager.run(undefined, () => {}), { code: 'SESSION_REQUIRED' });
  assert.equal(await manager.run(second.sessionId, () => 'other'), 'other');
  gate.resolve();
  await pending;
  await manager.shutdown();
});

test('operation failure releases the lock without destroying the execution environment', async context => {
  const { manager, connections } = await fixture(context);
  const session = await manager.connect(target);
  await assert.rejects(manager.run(session.sessionId, () => { throw new Error('script failed'); }), /script failed/);
  assert.equal(await manager.run(session.sessionId, () => 2), 2);
  assert.equal(connections[0].closes, 0);
  assert.equal(manager.listSessions()[0].busy, false);
  await manager.shutdown();
});

test('close is shared, prevents new work, and a new execution environment gets a new ID', async context => {
  const gate = deferred();
  const { manager, connections } = await fixture(context, { close: () => gate.promise });
  const session = await manager.connect(target);
  const first = manager.close({ sessionId: session.sessionId });
  const second = manager.close({ sessionId: session.sessionId });
  await assert.rejects(manager.run(session.sessionId, () => {}), { code: 'SESSION_NOT_READY' });
  await assert.rejects(manager.connect(target), { code: 'SESSION_CLOSING' });
  gate.resolve();
  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.equal(connections[0].closes, 1);
  assert.deepEqual(manager.listSessions(), []);
  assert.equal(await manager.close({ sessionId: session.sessionId }), false);
  const replacement = await manager.connect(target);
  assert.notEqual(replacement.sessionId, session.sessionId);
  await assert.rejects(manager.run(session.sessionId, () => {}), { code: 'SESSION_NOT_FOUND' });
  await manager.shutdown();
});

test('disconnect rejects in-flight work, cleans up and never replays the operation', async context => {
  const { manager, connections } = await fixture(context);
  const session = await manager.connect(target);
  const unfinished = deferred();
  let calls = 0;
  const pending = manager.run(session.sessionId, () => { calls++; return unfinished.promise; });
  const rejected = assert.rejects(pending, { code: 'SESSION_DISCONNECTED' });
  await nextTurn();
  connections[0].disconnect('process-terminated');
  await rejected;
  await nextTurn();
  assert.deepEqual(manager.listSessions(), []);
  assert.equal(connections[0].closes, 1);
  unfinished.reject(new Error('late RPC failure'));
  const replacement = await manager.connect(target);
  assert.notEqual(replacement.sessionId, session.sessionId);
  assert.equal(calls, 1);
  await manager.shutdown();
});

test('disconnect during initialization waits for acquisition to settle before cleanup', async context => {
  const gate = deferred();
  const { manager, connections } = await fixture(context, { open: async connection => {
    connection.disconnect('lost during open');
    await gate.promise;
  } });
  const first = manager.connect(target);
  const firstRejected = assert.rejects(first, { code: 'SESSION_DISCONNECTED' });
  await nextTurn();
  const joined = assert.rejects(manager.connect(target), { code: 'SESSION_DISCONNECTED' });
  assert.equal(connections[0].closes, 0);
  gate.resolve();
  await Promise.all([firstRejected, joined]);
  assert.equal(connections[0].closes, 1);
  assert.deepEqual(manager.listSessions(), []);
});

test('failed initialization releases reservations and allows reconnect', async context => {
  let fail = true;
  const { manager, connections } = await fixture(context, { open: async () => {
    if (fail) throw new Error('attach failed');
  } });
  await assert.rejects(manager.connect(target), /attach failed/);
  assert.deepEqual(manager.listSessions(), []);
  assert.equal(connections[0].closes, 1);
  fail = false;
  await manager.connect(target);
  await manager.shutdown();
});

test('failed cleanup retains reservations until explicit close succeeds', async context => {
  let fail = true;
  const { manager } = await fixture(context, { close: async () => {
    if (fail) throw new Error('LLDB detach failed');
  } });
  const session = await manager.connect(target);
  await assert.rejects(manager.close({ sessionId: session.sessionId }), /LLDB detach failed/);
  assert.equal(manager.listSessions()[0].state, 'closing');
  assert.equal(manager.listSessions()[0].cleanupError, 'LLDB detach failed');
  await assert.rejects(manager.connect(target), { code: 'SESSION_CLOSING' });
  await assert.rejects(manager.connect({ ...target, appId: 'other.app' }), { code: 'TARGET_CONFLICT' });
  fail = false;
  await manager.close({ sessionId: session.sessionId });
  assert.deepEqual(manager.listSessions(), []);
});

test('connect failure preserves errors and supports explicit cleanup before reconnect', async context => {
  let fail = true;
  const { manager } = await fixture(context, {
    open: async () => { if (fail) throw new Error('SDK failed'); },
    close: async () => { if (fail) throw new Error('cleanup failed'); },
  });
  await assert.rejects(manager.connect(target), error => {
    assert.equal(error.code, 'CONNECT_FAILED');
    assert.match(error.message, /SDK failed.*cleanup failed/);
    return true;
  });
  const failed = manager.listSessions()[0];
  assert.equal(failed.state, 'closing');
  assert.equal(failed.cleanupError, 'cleanup failed');
  await assert.rejects(manager.connect(target), { code: 'SESSION_CLOSING' });
  await assert.rejects(manager.connect({ ...target, appId: 'other.app' }), { code: 'TARGET_CONFLICT' });
  fail = false;
  await manager.close({ sessionId: failed.sessionId });
  const replacement = await manager.connect(target);
  assert.notEqual(replacement.sessionId, failed.sessionId);
  await manager.shutdown();
});

test('list and close of an established session do not wait for unrelated initialization', { timeout: 2000 }, async context => {
  const gate = deferred();
  const { manager } = await fixture(context, {
    open: connection => connection.target.appId === secondTarget.appId ? gate.promise : undefined,
  });
  const first = await manager.connect(target);
  const pending = manager.connect(secondTarget);
  await nextTurn();
  try {
    const listed = manager.listSessions();
    assert.equal(Array.isArray(listed), true);
    assert.deepEqual(listed.map(session => session.state), ['ready', 'connecting']);
    await manager.close({ sessionId: first.sessionId });
    assert.deepEqual(manager.listSessions().map(session => session.state), ['connecting']);
  } finally {
    gate.resolve();
    await pending;
    await manager.shutdown();
  }
});

test('initialization cleanup keeps its device reserved and is listed as closing', async context => {
  const gate = deferred();
  const entered = deferred();
  const { manager } = await fixture(context, {
    open: async () => { throw new Error('attach failed'); },
    close: async () => { entered.resolve(); await gate.promise; },
  });
  const rejected = assert.rejects(manager.connect(target), /attach failed/);
  await entered.promise;
  assert.equal(manager.listSessions()[0].state, 'closing');
  await assert.rejects(manager.connect(target), { code: 'SESSION_CLOSING' });
  await assert.rejects(manager.connect({ ...target, appId: 'other.app' }), { code: 'TARGET_CONFLICT' });
  gate.resolve();
  await rejected;
  assert.deepEqual(manager.listSessions(), []);
  await manager.shutdown();
});

test('repeat connect returns the existing environment without checking health', async context => {
  const { manager, connections } = await fixture(context, { check: async () => { throw new Error('runtime lost'); } });
  const first = await manager.connect(target);
  const replacement = await manager.connect(target);
  assert.equal(replacement.sessionId, first.sessionId);
  assert.equal(replacement.reused, true);
  assert.equal(connections[0].checks, 0);
  assert.equal(connections[0].closes, 0);
  await manager.shutdown();
});

test('shutdown waits for initialization, refuses new work and closes the acquired connection', async context => {
  const gate = deferred();
  const { manager, connections } = await fixture(context, { open: () => gate.promise });
  const pending = manager.connect(target);
  await nextTurn();
  const rejected = assert.rejects(pending, { code: 'SERVER_STOPPING' });
  const stopping = manager.shutdown();
  await assert.rejects(manager.connect(secondTarget), { code: 'SERVER_STOPPING' });
  await assert.rejects(manager.run(undefined, () => {}), { code: 'SERVER_STOPPING' });
  assert.equal(connections[0].closes, 0);
  gate.resolve();
  await Promise.all([rejected, stopping]);
  assert.equal(connections[0].closes, 1);
  assert.deepEqual(manager.listSessions(), []);
});

test('shutdown interrupts pending operations and attempts cleanup of every session', async context => {
  const { manager, connections } = await fixture(context, { close: async connection => {
    if (connection.target.appId === target.appId) throw new Error('cleanup failed');
  } });
  const first = await manager.connect(target);
  await manager.connect(secondTarget);
  const pending = manager.run(first.sessionId, () => new Promise(() => {}));
  const rejected = assert.rejects(pending, { code: 'SESSION_CLOSED' });
  await assert.rejects(manager.shutdown(), AggregateError);
  await rejected;
  assert.deepEqual(connections.map(connection => connection.closes), [1, 1]);
  assert.equal(manager.listSessions().length, 1);
});

test('Frida resource cleanup runs before script teardown and retries only unfinished resources', async () => {
  const order = [];
  const { Session } = await loadSession();
  const connection = new Session(target);
  let fail = true;
  connection.own({ close: async () => { order.push('xctest'); } });
  connection.own({ close: async () => {
    order.push('lldb');
    if (fail) throw new Error('detach failed');
  } });
  connection.sdkScript = { unload: async () => { order.push('script'); } };
  connection.fridaSession = { isDetached: () => false, detach: async () => { order.push('session'); } };
  await assert.rejects(connection.close(), { code: 'CLEANUP_FAILED' });
  assert.deepEqual(order, ['lldb', 'xctest', 'script', 'session']);
  fail = false;
  await connection.close();
  assert.deepEqual(order, ['lldb', 'xctest', 'script', 'session', 'lldb']);
  assert.equal(connection.resources.length, 0);
});

test('invalid target input is rejected before allocating any connection', async context => {
  const { manager, connections } = await fixture(context);
  for (const input of [
    { ...target, platform: 'other' }, { ...target, deviceId: ' ' },
    { ...target, appId: ' example.app' }, { ...target, endpoint: { port: 0 } },
    { ...target, endpoint: { host: 'not-an-address', port: 1234 } },
  ]) await assert.rejects(manager.connect(input));
  assert.equal(connections.length, 0);
});

test('a lost environment never starts an operation that has not entered its callback', async context => {
  const { manager, connections } = await fixture(context);
  const session = await manager.connect(target);
  let calls = 0;
  const pending = manager.run(session.sessionId, () => { calls++; });
  const rejected = assert.rejects(pending, { code: 'SESSION_DISCONNECTED' });
  connections[0].disconnect('terminated before dispatch');
  await rejected;
  await nextTurn();
  assert.equal(calls, 0);
  assert.deepEqual(manager.listSessions(), []);
});

test('cleanup after passive disconnect reports failure and keeps the target reserved', async context => {
  let fail = true;
  const { manager, connections, errors } = await fixture(context, { close: async () => {
    if (fail) throw new Error('resource still active');
  } });
  const session = await manager.connect(target);
  connections[0].disconnect('transport lost');
  await nextTurn();
  assert.equal(errors.length, 1);
  assert.equal(manager.listSessions()[0].state, 'closing');
  await assert.rejects(manager.connect(target), { code: 'SESSION_CLOSING' });
  assert.equal(connections.length, 1);
  fail = false;
  await manager.close({ sessionId: session.sessionId });
  const replacement = await manager.connect(target);
  assert.notEqual(replacement.sessionId, session.sessionId);
  await manager.shutdown();
});

test('shutdown coalesces calls and preserves cleanup failures', async () => {
  const order = [];
  const manager = await loadSessions(() => ({
    async open() {},
    async close() { order.push('connection'); throw new Error('connection failed'); },
  }));
  await manager.connect(target);
  const stopping = manager.shutdown();
  assert.equal(manager.shutdown(), stopping);
  await assert.rejects(stopping, error => {
    assert.deepEqual(error.errors.map(failure => failure.message), ['connection failed']);
    return true;
  });
  assert.deepEqual(order, ['connection']);
  await assert.rejects(manager.connect(target), { code: 'SERVER_STOPPING' });
});

test('an empty session manager can shut down without opening sessions', async () => {
  const manager = await loadSessions(() => assert.fail('unexpected connection'));
  assert.deepEqual(manager.listSessions(), []);
  await manager.shutdown();
});

test('automatic selection and explicit UDIDs share a session, and simulators reserve shared ports', async () => {
  const manager = await loadSessions(() => ({ async open() {}, async close() {} }),
    async ({ deviceId }) => ({ id: deviceId === 'other' ? 'other' : 'sim', simulator: true }));
  const app = { platform: 'ios', appId: 'demo' };
  const first = await manager.connect(app);
  const second = await manager.connect({ ...app, deviceId: 'sim' });
  assert.equal(first.deviceId, 'sim');
  assert.equal(second.sessionId, first.sessionId);
  assert.equal(second.reused, true);
  await assert.rejects(manager.connect({ ...app, deviceId: 'other' }), { code: 'TARGET_CONFLICT' });
  await manager.close();
  assert.equal((await manager.connect({ ...app, deviceId: 'other' })).deviceId, 'other');
  await manager.shutdown();
});

test('shutdown while discovering devices prevents late session creation', async () => {
  const gate = deferred();
  const manager = await loadSessions(() => assert.fail('session created after shutdown'), () => gate.promise);
  const pending = manager.connect(target);
  await manager.shutdown();
  gate.resolve({ id: target.deviceId });
  await assert.rejects(pending, { code: 'SERVER_STOPPING' });
});

test('explicit IDs reuse pending and ready sessions without queries, omitted IDs always rediscover', async () => {
  const gate = deferred();
  const queries = [];
  const manager = await loadSessions(() => ({ open: () => gate.promise, async close() {} }),
    async ({ deviceId }) => {
      queries.push(deviceId);
      if (!deviceId) throw Object.assign(new Error('Ambiguous'), { code: 'MULTIPLE_DEVICES' });
      return { id: deviceId };
    });
  const app = { platform: 'ios', appId: 'demo' };
  const first = manager.connect({ ...app, deviceId: 'udid' });
  await nextTurn();
  const join = manager.connect({ ...app, deviceId: 'udid' });
  gate.resolve();
  const [created, joined] = await Promise.all([first, join]);
  assert.equal(joined.sessionId, created.sessionId);
  assert.equal(joined.reused, true);
  const reused = await manager.connect({ ...app, deviceId: 'udid' });
  assert.equal(reused.sessionId, created.sessionId);
  assert.equal(reused.reused, true);
  assert.deepEqual(queries, ['udid']);
  await assert.rejects(manager.connect(app), { code: 'MULTIPLE_DEVICES' });
  assert.deepEqual(queries, ['udid', undefined]);
  await manager.close();
  assert.equal((await manager.connect({ ...app, deviceId: 'udid' })).reused, false);
  assert.deepEqual(queries, ['udid', undefined, 'udid']);
  await manager.shutdown();
});
