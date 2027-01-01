import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { WebSocketServer } from 'ws';

import { handleMessage } from '../../src/mcp/protocol.js';

test('stdio forwards valid tools and preserves SDK success and failure results', async (t) => {
  const backend = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(backend, 'listening');
  const calls = [];
  backend.on('connection', (socket) =>
    socket.on('message', (data) => {
      const { id, method, params } = JSON.parse(data);
      calls.push({ method, params });
      if (method === 'execCommand') {
        let result;
        switch (params.command.name) {
          case 'inspect':
            if (params.command.action === 'ui') result = false;
            else if (params.command.watchId === 'partial') result = { data: [{ message: 'first' }], error: 'limit' };
            else if (params.command.watchId) result = { data: [] };
            else result = { watchId: 'w' };
            break;
          case 'drive':
            if (params.command.action === 'click') {
              socket.send(JSON.stringify({ id, ok: false, result: null, error: { code: 'TARGET_NOT_FOUND' } }));
              return;
            }
            result = null;
            break;
          case 'override': result = params.command.action === 'list' ? [{ overrideId: 'o' }] : { overrideId: 'o' }; break;
          default: assert.fail('Unexpected command: ' + params.command.name);
        }
        socket.send(JSON.stringify({ id, ok: true, result }));
        return;
      }
      const sessionResults = {
        'session.close': false,
        'session.list': [],
        'session.connect': { sessionId: 's', reused: true, state: 'ready', busy: false },
      };
      assert.ok(Object.hasOwn(sessionResults, method), method);
      const result = sessionResults[method];
      socket.send(JSON.stringify({ id, ok: true, result, error: null }));
    })
  );
  t.after(() => backend.close());
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const child = spawn(process.execPath, ['test/mcp/helpers/mcp.js', String(backend.address().port)], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  t.after(() => child.kill());
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  async function send(method, params) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n');
    const reply = JSON.parse((await lines.next()).value);
    assert.equal(reply.id, id);
    return reply;
  }
  const initialized = await send('initialize');
  assert.equal(initialized.result.serverInfo.version, manifest.version);
  const { result } = await send('tools/list');
  assert.deepEqual(
    result.tools.map((tool) => tool.name),
    ['drive.click', 'drive.longPress', 'drive.input', 'drive.scroll', 'drive.wait', 'exec', 'inspect.ui.state', 'inspect.ui.tree', 'inspect.ui.layout', 'inspect.ui.style', 'inspect.ui.screenshot', 'inspect.log', 'inspect.method', 'inspect.source', 'inspect.current', 'inspect.stop', 'override.method', 'override.field', 'override.source', 'override.list', 'override.remove', 'session.connect', 'session.list', 'session.close']
  );
  for (const { inputSchema } of result.tools) {
    for (const schema of inputSchema.oneOf ?? [inputSchema]) assert.equal(schema.properties?.port, undefined);
  }
  assert.equal((await send('tools/call', { name: 'session.list', arguments: { port: 12345 } })).error.code, -32602);
  assert.equal((await send('tools/call', { name: 'session.close', arguments: { session: ' ' } })).error.code, -32602);
  assert.equal(calls.length, 0);
  const target = { platform: 'android', deviceId: 'a', appId: 'b' };
  const automatic = { platform: 'android', app: 'b' };
  assert.equal((await send('tools/call', {
    name: 'session.connect', arguments: { ...automatic, endpoint: '127.0.0.1:8484' },
  })).error.code, -32602);
  for (const [action, args, expected] of [
    ['connect', { platform: 'android', device: 'a', app: 'b' }, { sessionId: 's', reused: true }],
    ['connect', automatic, { sessionId: 's', reused: true }],
    ['list', {}, { sessions: [] }],
    ['close', { session: 's' }, { closed: false }],
  ]) {
    const reply = await send('tools/call', { name: `session.${action}`, arguments: args });
    assert.deepEqual(reply.result.structuredContent, expected);
  }
  const visible = await send('tools/call', {
    name: 'inspect.ui.state',
    arguments: {
      session: 's',
      state: 'visible',
      target: ['text::Continue'],
    },
  });
  assert.equal(visible.result.isError, false);
  assert.deepEqual(visible.result.structuredContent, { result: false });
  const clicked = await send('tools/call', {
    name: 'drive.click',
    arguments: {
      session: 's',
      target: { x: 3, y: 4 },
    },
  });
  assert.equal(clicked.result.isError, true);
  assert.deepEqual(clicked.result.structuredContent, { code: 'TARGET_NOT_FOUND' });
  for (const [{ action, ...args }, expected] of [
    [{ action: 'list' }, { overrides: [{ overrideId: 'o' }] }],
    [{ action: 'remove', overrideId: 'o' }, { overrideId: 'o' }],
  ]) {
    const reply = await send('tools/call', { name: 'override.' + action, arguments: { session: 's', ...args } });
    assert.deepEqual(reply.result.structuredContent, expected);
  }
  for (const { action, ...args } of [
    { action: 'method', class: 'Demo', method: 'render', 'argument-types': ['int'], stack: 2 },
    { action: 'source', file: '/tmp/Demo.java', line: 8 },
  ]) {
    const reply = await send('tools/call', { name: 'inspect.' + action, arguments: args });
    assert.equal(reply.result.isError, false);
  }
  assert.deepEqual(calls, [
    { method: 'session.connect', params: target },
    { method: 'session.connect', params: { platform: 'android', appId: 'b' } },
    { method: 'session.list', params: {} },
    { method: 'session.close', params: { sessionId: 's' } },
    {
      method: 'execCommand',
      params: {
        sessionId: 's',
        cwd: process.cwd(),
        command: {
          name: 'inspect',
          action: 'ui',
          operation: 'visible',
          target: ['text::Continue'],
        },
      },
    },
    {
      method: 'execCommand',
      params: {
        sessionId: 's',
        cwd: process.cwd(),
        command: {
          name: 'drive',
          action: 'click',
          target: { x: 3, y: 4 },
        },
      },
    },
    { method: 'execCommand', params: { sessionId: 's', cwd: process.cwd(), command: { name: 'override', action: 'list' } } },
    { method: 'execCommand', params: { sessionId: 's', cwd: process.cwd(), command: { name: 'override', action: 'remove', overrideId: 'o' } } },
    { method: 'execCommand', params: { cwd: process.cwd(), command: {
      name: 'inspect', action: 'method', definition: { className: 'Demo', method: 'render', argumentTypes: ['int'] }, stack: 2,
    } } },
    { method: 'execCommand', params: { cwd: process.cwd(), command: {
      name: 'inspect', action: 'source', definition: { file: '/tmp/Demo.java', line: 8 },
    } } },
  ]);

  for (const [name, action, args, fields] of [
    ['drive.longPress', 'long-press', {}, {}],
    ['drive.input', 'input', { text: 'hello' }, { text: 'hello' }],
    ['drive.scroll', 'scroll', { direction: 'up' }, { direction: 'up' }],
    ['drive.wait', 'wait', { state: 'visible', 'timeout-ms': 8000 }, { state: 'visible', timeoutMs: 8000 }],
  ]) {
    const reply = await send('tools/call', { name, arguments: { target: 'button', ...args } });
    assert.equal(reply.result.isError, false);
    assert.deepEqual(reply.result.structuredContent, {});
    assert.deepEqual(calls.at(-1).params.command, { name: 'drive', action, target: 'button', ...fields });
  }
  for (const [tool, args, command] of [
    ['inspect.ui.layout', { target: 'cart' }, { action: 'ui', operation: 'layout', target: 'cart' }],
    ['inspect.ui.style', { target: 'meuId::12' }, { action: 'ui', operation: 'style', target: 'meuId::12' }],
    ['inspect.ui.screenshot', {}, { action: 'ui', operation: 'screenshot' }],
    ['inspect.log', { tag: 'Checkout' }, { action: 'log', tags: ['Checkout'] }],
    ['inspect.current', { watchId: 'w' }, { action: 'current', watchId: 'w' }],
    ['inspect.stop', { watchId: 'w' }, { action: 'stop', watchId: 'w' }],
  ]) {
    const reply = await send('tools/call', { name: tool, arguments: args });
    assert.equal(reply.result.isError, false);
    assert.deepEqual(calls.at(-1).params.command, { name: 'inspect', ...command });
  }
  const partial = await send('tools/call', { name: 'inspect.stop', arguments: { watchId: 'partial' } });
  assert.equal(partial.result.isError, true);
  assert.deepEqual(partial.result.structuredContent, { data: [{ message: 'first' }], error: 'limit' });
  const exit = once(child, 'exit');
  child.stdin.end();
  assert.deepEqual(await exit, [0, null]);
});

test('invalid tool arguments fail before contacting the backend', async () => {
  for (const [name, args] of [
    ['inspect', { session: 's', operation: 'tree', target: 'button' }],
    ['override', { action: 'list' }],
    ['override.remove', {}],
    ['override.method', { class: 'Demo', method: 'run' }],
    ['override.method', { class: 'Demo', method: 'run', selector: '- run', return: 0 }],
    ['override.method', { class: 'Demo', selector: '- run', 'argument-types': [], return: 0 }],
    ['override.field', { class: 'Demo', field: 'count' }],
    ['override.field', { class: 'Demo', field: 'count', value: 0, 'value-js': './value.js' }],
    ['override.source', { file: 'Demo.java', line: 8, 'condition-js': './cond.js' }],
    ['override.source', { file: 'Demo.java', line: 8, values: {}, 'value-js': './value.js' }],
    ['override.source', { file: 'Demo.java', line: 8, 'early-return': '0', 'early-return-js': './value.js' }],
    ['inspect.log', { session: 's', tag: [] }],
    ['inspect.log', { session: 's', tag: ['bad\0tag'] }],
    ['inspect.stop', { session: 's' }],
    ['inspect.current', { watchId: ' ' }],
    ['list_sessions', {}],
    ['session.close', { sessionId: 's' }],
    ['drive', { action: 'click', target: 'button' }],
    ['drive.click', {}],
    ['drive.click', { action: 'click', target: 'button' }],
    ['drive.input', { session: 's', target: 'button' }],
    ['drive.wait', { session: 's', target: { x: 1, y: 2 }, state: 'visible' }],
    ['inspect.ui.tree', { session: 's', target: 'button', depth: 65 }],
    ['inspect.ui.layout', { session: 's', target: 'button', space: 'window' }],
    ['inspect.ui.style', {}],
    ['inspect.ui.style', { target: 'button', depth: 1 }],
    ['inspect.ui.screenshot', { session: 's', 'in-window': true }],
  ]) {
    const request = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } };
    const reply = await handleMessage(JSON.stringify(request));
    assert.equal(reply.error.code, -32602, name + ': ' + JSON.stringify(args));
  }
});
