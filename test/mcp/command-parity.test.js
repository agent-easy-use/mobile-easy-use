import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { testClient } from './helpers/client.js';
import { handleMessage } from '../../src/mcp/protocol.js';
import { params as inspectParams } from '../../src/cli/inspect/index.js';
import { params as overrideParams } from '../../src/cli/override/index.js';

test('inspect and override produce the same commands as CLI including callbacks and JSON values', async t => {
  const backend = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(backend, 'listening');
  t.after(() => backend.close());
  const client = testClient(backend.address().port);
  const requests = [];
  backend.on('connection', socket => socket.on('message', data => {
    const request = JSON.parse(data);
    requests.push(request);
    socket.send(JSON.stringify({ id: request.id, ok: true, result: {} }));
  }));
  const cases = [
    ['inspect.ui.style', { target: 'meuId::12' }],
    ['inspect.ui.tree', { target: 'R.id.root', depth: 2 }],
    ['inspect.ui.tree', { target: 'R.id.root', space: 'target' }],
    ['inspect.method', { class: 'Demo', method: 'run', 'filter-js': 'export default () => true', 'enter-js': 'export default () => ({})', 'leave-js': 'export default () => ({})' }],
    ['inspect.source', { file: '/tmp/Demo.java', line: 8, capture: { value: 'input' }, 'condition-js': './conditions.js#match' }],
    ['inspect.source', { file: '/tmp/Demo.java', line: 8, 'capture-js': 'export default () => ({})' }],
    ['override.method', { class: 'Demo', method: 'run', return: null }],
    ['override.method', { class: 'Demo', selector: '- run', 'return-js': 'export default () => 3', 'filter-js': 'export default () => true' }],
    ['override.field', { class: 'Demo', field: 'flag', value: false }],
    ['override.field', { class: 'Demo', field: 'flag', 'value-js': 'export default () => false' }],
    ['override.source', { file: '/tmp/Demo.java', line: 8, values: { input: 3 }, 'early-return': '40' }],
    ['override.source', { file: '/tmp/Demo.java', line: 8, 'value-js': 'export default () => ({})', 'early-return-js': 'export default () => 40', 'condition-js': './conditions.js#match' }],
  ];
  for (const [name, args] of cases) {
    const reply = await handleMessage(JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args },
    }), client);
    assert.equal(reply.result.isError, false, JSON.stringify(reply));
    const [group, action, operation] = name.split('.');
    const values = { ...args };
    if (values.target !== undefined) values.target = [JSON.stringify(values.target)];
    for (const flag of ['capture', 'return', 'value', 'values']) {
      if (values[flag] !== undefined) values[flag] = JSON.stringify(values[flag]);
    }
    const expected = (group === 'inspect' ? inspectParams : overrideParams)(values, operation === undefined ? [action] : [action, operation]);
    if (args['condition-js']) assert.equal(expected.command.conditionJs, args['condition-js']);
    assert.deepEqual(requests.at(-1).params, JSON.parse(JSON.stringify(expected)));
  }
  const count = requests.length;
  for (const [name, args] of [
    ['override.method', { class: 'Demo', method: 'run', return: 1, 'return-js': 'export default () => 2' }],
    ['inspect.source', { file: 'Demo.java', line: 8, capture: {}, 'capture-js': 'export default () => ({})' }],
  ]) {
    const reply = await handleMessage(JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args },
    }), client);
    assert.equal(reply.error.code, -32602);
  }
  assert.equal(requests.length, count);
});

test('tree accepts all five spaces and keeps space exclusive to tree', () => {
  const inspect = (operation, options = {}) =>
    inspectParams({ target: ['R.id.root'], ...options }, ['ui', operation]).command;
  assert.equal('space' in inspect('tree'), false);
  for (const space of ['local', 'parent', 'target', 'window', 'screen']) {
    assert.equal(inspect('tree', { space }).space, space);
    assert.throws(() => inspect('layout', { space }), /--space/);
    assert.throws(() => inspect('style', { space }), /--space/);
  }
  assert.throws(() => inspect('tree', { space: 'global' }), /--space/);
  assert.throws(() => inspect('visible', { space: 'local' }), /--space/);
});
