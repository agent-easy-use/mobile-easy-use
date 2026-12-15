import Ajv from 'ajv';
import { readFileSync } from 'node:fs';
import { formatWorkflow } from '../help/workflow.js';
import { help } from './tools/help.js';
import { exec } from './tools/exec.js';
import { server } from './tools/server.js';
import { connectSession, listSessions, closeSession } from './tools/session.js';
import { driveTools } from './tools/drive.js';
import { overrideTools } from './tools/override.js';
import { inspectTools } from './tools/inspect.js';

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
const tools = [...driveTools, exec, help, ...inspectTools, ...overrideTools, server, connectSession, listSessions, closeSession];
// --port is a client option on every CLI command. Keep it out of backend method parameters.
const portSchema = { type: 'integer', minimum: 1, maximum: 65535 };
function withPort(schema) {
  if (schema.oneOf) return { ...schema, oneOf: schema.oneOf.map(withPort) };
  return { ...schema, properties: { ...schema.properties, port: portSchema } };
}

const ajv = new Ajv();
const handlers = new Map();
const descriptions = tools.map(({ name, description, inputSchema, run }) => {
  const schema = name === 'help' ? inputSchema : withPort(inputSchema);
  handlers.set(name, { run, validate: ajv.compile(schema) });
  return { name, description, inputSchema: schema };
});

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

async function callTool(id, params, port) {
  const name = params?.name;
  const tool = handlers.get(name);
  if (!tool) return rpcError(id, -32602, 'Unknown tool: ' + name);

  const args = params.arguments === undefined ? {} : params.arguments;
  if (!tool.validate(args)) {
    return rpcError(
      id,
      -32602,
      'Invalid arguments for ' + name + ': ' + ajv.errorsText(tool.validate.errors)
    );
  }

  const { port: backendPort = port, ...options } = args;
  const response = await tool.run(backendPort, options);
  let value = response.ok ? response.result : response.error;
  if (!response.ok && value.code === 'SESSION_REQUIRED') {
    value = { ...value, message: value.message + ' To select a session, pass a sessionId from session.list as "session".' };
  }
  return {
    jsonrpc: '2.0',
    id,
    result: {
      content: [{ type: 'text', text: response.text ?? JSON.stringify(value) }],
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
        instructions: formatWorkflow('mcp'),
        serverInfo: { name: 'mobile-easy-use', version },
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
