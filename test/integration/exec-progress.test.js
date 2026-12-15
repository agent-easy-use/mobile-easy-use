import assert from 'node:assert/strict';
import test from 'node:test';
import { getProgressReporter } from '../../sdk/common/progress.js';
import { installRuntimeRpc } from '../../sdk/common/runtime.js';
import { request } from '../../src/client/request.js';
import { listenWebSocket } from '../../src/server/transport/websocket.js';
import { loadExec, loadSession } from '../mcp/helpers/server-modules.js';

test('exec streams SDK progress to its caller and releases the reporter after success or failure', async t => {
  const { Session } = await loadSession();
  const session = new Session({});
  const messages = [];
  let savedReporter;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  t.after(() => {
    delete globalThis.rpc;
    delete globalThis.Script;
    delete globalThis.send;
  });

  // Replace the Frida transport while keeping the SDK RPC, session and WebSocket paths real.
  globalThis.rpc = {};
  globalThis.send = payload => {
    messages.push(payload);
    void session.handleMessage({ type: 'send', payload });
  };
  globalThis.Script = { async load() {
    return { async default(args) {
      await Promise.resolve();
      const report = getProgressReporter();
      savedReporter?.('stale');
      savedReporter = report;
      report('started');
      await gate;
      if (args.fail) throw new Error('script failed');
      report('finished');
      return args;
    } };
  } };
  installRuntimeRpc();
  session.sdkScript = { exports: rpc.exports };
  const { exec } = await loadExec({ run: (_id, operation, context) => session.run(operation, context) });
  const params = { script: 'export default function () {}', args: { fail: false } };
  const server = await listenWebSocket({ port: 0, commands: new Map([['exec', exec]]) });
  t.after(() => server.close());
  const call = (args, onProgress) => request(server.address.port, 'exec', { ...params, args }, 3000, onProgress);
  const updates = [];
  const result = await call(params.args, event => {
    updates.push(event);
    release();
  });
  assert.deepEqual(updates, ['started', 'finished']);
  assert.deepEqual(result.result, params.args);
  assert.ok(messages.every(event => event.requestId === result.id));

  const failure = await call({ fail: true }, event => updates.push(event));
  assert.equal(failure.error.message, 'script failed');
  savedReporter('late');
  assert.equal(messages.length, 3);
  assert.equal(messages[2].requestId, failure.id);
  assert.deepEqual(updates, ['started', 'finished', 'started']);
  assert.equal(session.progressRequest, null);

  const quiet = await call(params.args);
  assert.deepEqual(quiet.result, params.args);
  assert.equal(messages.length, 3);
});

test('sessions forward only progress for the active request, including across disconnects', async () => {
  const { Session } = await loadSession();
  const first = new Session({});
  const second = new Session({});
  const received = [];
  function emit(session, requestId, payload) {
    return session.handleMessage({ type: 'send', payload: {
      source: 'mobile-easy-use', channel: 'progress', requestId, payload,
    } });
  }

  // Two clients may use the same request ID on different sessions.
  await Promise.all([first, second].map((session, index) => session.run(async () => {
    await emit(session, 'old', 'stale');
    await emit(session, 'active', index);
  }, { requestId: 'active', onProgress: value => received.push([index, value]) })));
  assert.deepEqual(received, [[0, 0], [1, 1]]);

  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const interrupted = first.run(() => pending, { requestId: 'last', onProgress: value => received.push(value) });
  first.invalidate('device disconnected');
  await assert.rejects(interrupted);
  await emit(first, 'last', 'late');
  release();
  assert.equal(received.length, 2);
});
