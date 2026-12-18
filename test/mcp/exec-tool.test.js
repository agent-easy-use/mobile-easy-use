import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { testClient } from './helpers/client.js';
import { handleMessage } from '../../src/mcp/protocol.js';
import { params as cliParams } from '../../src/cli/exec/index.js';

test('MCP exec matches CLI parameters and preserves JSON return values', async t => {
  const backend = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(backend, 'listening');
  t.after(() => backend.close());
  const client = testClient(backend.address().port);
  const requests = [];
  let result;
  backend.on('connection', socket => socket.on('message', data => {
    const request = JSON.parse(data);
    requests.push(request);
    socket.send(JSON.stringify({ id: request.id, ok: true, result }));
  }));
  async function call(args) {
    return handleMessage(JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'exec', arguments: args },
    }), client);
  }
  for (const value of [false, 0, '', null, [1, 2], { ok: false }]) {
    result = value;
    const args = { script: 'export default function(args) { return args; }', args: value };
    const reply = await call(args);
    assert.equal(reply.result.isError, false);
    assert.deepEqual(reply.result.structuredContent, { result: value });
    assert.deepEqual(requests.at(-1).params, cliParams({ args: JSON.stringify(value) }, [args.script]));
    assert.equal(requests.at(-1).method, 'exec');
  }
  await call({ script: './probe.js#run', session: 's' });
  assert.deepEqual(requests.at(-1).params, {
    script: './probe.js#run', cwd: process.cwd(), sessionId: 's',
  });
  const count = requests.length;
  for (const args of [{}, { file: 'probe.js', code: '' }, { script: ' ' }, { script: './probe.js', method: 'run' }]) {
    assert.equal((await call(args)).error.code, -32602);
  }
  assert.equal(requests.length, count);
});
