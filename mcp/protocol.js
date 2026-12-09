import Ajv from 'ajv';
import { MCP_VERSION } from '../src/package-info.js';
import { exec } from './tools/exec.js';
import { server } from './tools/server.js';
import { session } from './tools/session.js';
import { drive } from './tools/drive.js';
import { override } from './tools/override.js';
import { inspect } from './tools/inspect.js';

const tools = [drive, exec, inspect, override, server, session];
// --port is a client option on every CLI command. Keep it out of backend method parameters.
const portSchema = { type: 'integer', minimum: 1, maximum: 65535 };
function withPort(schema) {
  if (schema.oneOf) return { ...schema, oneOf: schema.oneOf.map(withPort) };
  return { ...schema, properties: { ...schema.properties, port: portSchema } };
}

const ajv = new Ajv();
const handlers = new Map();
const descriptions = tools.map(({ name, description, inputSchema, run }) => {
  const schema = withPort(inputSchema);
  handlers.set(name, { run, validate: ajv.compile(schema) });
  return { name, description, inputSchema: schema };
});

// Older preview clients use the names from the server protocol.
const aliases = {
  sessionId: 'session', deviceId: 'device', appId: 'app', tags: 'tag',
  inWindow: 'in-window', timeoutMs: 'timeout-ms', intervalMs: 'interval-ms',
};

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

async function callTool(id, params, port) {
  const name = params?.name;
  const legacySessionAction = { list_sessions: 'list', list: 'list', connect: 'connect', close: 'close' }[name];
  const tool = handlers.get(legacySessionAction ? 'session' : name);
  if (!tool) return rpcError(id, -32602, 'Unknown tool: ' + name);

  let args = params.arguments === undefined ? {} : params.arguments;
  if (args && typeof args === 'object' && !Array.isArray(args)) {
    args = { ...args };
    if (legacySessionAction) args.action = legacySessionAction;
    for (const [legacy, current] of Object.entries(aliases)) {
      if (!Object.hasOwn(args, legacy)) continue;
      if (Object.hasOwn(args, current)) return rpcError(id, -32602, 'Conflicting arguments: ' + legacy + ' and ' + current);
      args[current] = args[legacy];
      delete args[legacy];
    }
  }
  if (!tool.validate(args)) {
    return rpcError(
      id,
      -32602,
      'Invalid arguments for ' + name + ': ' + ajv.errorsText(tool.validate.errors)
    );
  }

  const { port: backendPort = port, ...options } = args;
  const response = await tool.run(backendPort, options);
  const value = response.ok ? response.result : response.error;
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [{ type: 'text', text: JSON.stringify(value) }],
      structuredContent: value,
      isError: !response.ok,
    },
  };
}

export async function handleMessage(line, port) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return rpcError(null, -32700, 'Parse error');
  }
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return rpcError(null, -32600, 'Invalid Request');
  }
  const { id, method, params } = message;
  if (id === undefined) return;
  let result;
  switch (method) {
    case 'initialize':
      result = {
        protocolVersion: '2025-11-25',
        capabilities: { tools: {} },
        serverInfo: { name: 'mobile-easy-use', version: MCP_VERSION },
      };
      break;
    case 'ping':
      result = {};
      break;
    case 'tools/list':
      result = { tools: descriptions };
      break;
    case 'tools/call':
      try {
        return await callTool(id, params, port);
      } catch (error) {
        return rpcError(id, -32603, error.message);
      }
    default:
      return rpcError(id, -32601, 'Method not found');
  }
  return { jsonrpc: '2.0', id, result };
}
