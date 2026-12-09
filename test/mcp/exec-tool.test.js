import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { WebSocketServer } from 'ws';
import { handleMessage } from '../../src/mcp/protocol.js';
import { params as cliParams } from '../../src/cli/exec/index.js';

test('MCP exec matches CLI parameters and preserves JSON return values', async t => {
  const backend = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(backend, 'listening');
  t.after(() => backend.close());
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
    }), backend.address().port);
  }
  for (const value of [false, 0, '', null, [1, 2], { ok: false }]) {
    result = value;
    const args = { code: 'export function main(args) { return args; }', args: value };
    const reply = await call(args);
    assert.equal(reply.result.isError, false);
    assert.deepEqual(reply.result.structuredContent, { result: value });
    assert.deepEqual(requests.at(-1).params, cliParams({ ...args, method: 'main', args: JSON.stringify(value) }, []));
    assert.equal(requests.at(-1).method, 'exec');
  }
  await call({ file: './probe.js', method: 'run', session: 's' });
  assert.deepEqual(requests.at(-1).params, {
    filePath: resolve('probe.js'), method: 'run', cwd: process.cwd(), sessionId: 's',
  });
  const count = requests.length;
  for (const args of [{}, { file: 'probe.js', code: '' }, { code: '', method: ' ' }]) {
    assert.equal((await call(args)).error.code, -32602);
  }
  assert.equal(requests.length, count);
});
