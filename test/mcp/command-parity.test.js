import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { handleMessage } from '../../src/mcp/protocol.js';
import { params as inspectParams } from '../../src/cli/inspect/index.js';
import { params as overrideParams } from '../../src/cli/override/index.js';

test('inspect and override produce the same commands as CLI including callbacks and JSON values', async t => {
  const backend = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(backend, 'listening');
  t.after(() => backend.close());
  const requests = [];
  backend.on('connection', socket => socket.on('message', data => {
    const request = JSON.parse(data);
    requests.push(request);
    socket.send(JSON.stringify({ id: request.id, ok: true, result: {} }));
  }));
  const cases = [
    ['inspect', { action: 'ui', operation: 'tree', target: 'R.id.root', depth: 2 }],
    ['inspect', { action: 'method', class: 'Demo', method: 'run', 'filter-js': 'export default () => true', 'enter-js': 'export default () => ({})', 'leave-js': 'export default () => ({})' }],
    ['inspect', { action: 'source', file: '/tmp/Demo.java', line: 8, capture: { value: 'input' }, condition: './conditions.js#match' }],
    ['inspect', { action: 'source', file: '/tmp/Demo.java', line: 8, 'capture-js': 'export default () => ({})' }],
    ['override.method', { class: 'Demo', method: 'run', return: null }],
    ['override.method', { class: 'Demo', selector: '- run', 'return-js': 'export default () => 3', 'filter-js': 'export default () => true' }],
    ['override.field', { class: 'Demo', field: 'flag', value: false }],
    ['override.field', { class: 'Demo', field: 'flag', 'value-js': 'export default () => false' }],
    ['override.source', { file: '/tmp/Demo.java', line: 8, values: { input: 3 }, 'early-return': '40' }],
    ['override.source', { file: '/tmp/Demo.java', line: 8, 'value-js': 'export default () => ({})', 'early-return-js': 'export default () => 40', condition: './conditions.js#match' }],
  ];
  for (const [name, args] of cases) {
    const reply = await handleMessage(JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args },
    }), backend.address().port);
    assert.equal(reply.result.isError, false, JSON.stringify(reply));
    const { action = name.split('.')[1], operation, ...values } = args;
    if (values.target !== undefined) values.target = [JSON.stringify(values.target)];
    for (const flag of ['capture', 'return', 'value', 'values']) {
      if (values[flag] !== undefined) values[flag] = JSON.stringify(values[flag]);
    }
    const expected = (name === 'inspect' ? inspectParams : overrideParams)(values, operation === undefined ? [action] : [action, operation]);
    assert.deepEqual(requests.at(-1).params, JSON.parse(JSON.stringify(expected)));
  }
  const count = requests.length;
  for (const [name, args] of [
    ['override.method', { class: 'Demo', method: 'run', return: 1, 'return-js': 'export default () => 2' }],
    ['inspect', { action: 'source', file: 'Demo.java', line: 8, capture: {}, 'capture-js': 'export default () => ({})' }],
  ]) {
    const reply = await handleMessage(JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args },
    }), backend.address().port);
    if (name === 'override.method') assert.equal(reply.error.code, -32602);
    else assert.equal(reply.result.isError, true);
  }
  assert.equal(requests.length, count);
});
