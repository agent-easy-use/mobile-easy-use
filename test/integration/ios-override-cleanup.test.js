import assert from 'node:assert/strict';
import test from 'node:test';
import { source } from '../../sdk/ios/override/source.js';

test('iOS override cleanup shares failures, retries, and reports removal once', async t => {
  let receive;
  let removalAttempts = 0;
  const reports = [];
  globalThis.Process = { id: 1 };
  globalThis.recv = (_type, callback) => { receive = callback; };
  globalThis.send = event => {
    if (event.channel === 'override.source') {
      reports.push(event.payload);
      return;
    }
    const { action } = event.payload;
    if (action === 'ios.debugger.remove' && ++removalAttempts === 1) {
      receive({ payload: { ok: false, responsePayload: { error: { message: 'remove failed' } } } });
    } else {
      receive({ payload: { ok: true, responsePayload: {} } });
    }
  };
  t.after(() => {
    delete globalThis.Process;
    delete globalThis.recv;
    delete globalThis.send;
  });

  const remove = await source({ file: 'Example.m', line: 1 }, { count: '1' });
  await Promise.all([assert.rejects(remove(), /remove failed/), assert.rejects(remove(), /remove failed/)]);
  assert.equal(removalAttempts, 1);
  assert.equal(reports.length, 0);

  await Promise.all([remove(), remove()]);
  await remove();
  assert.equal(removalAttempts, 2);
  assert.equal(reports.length, 1);
});
