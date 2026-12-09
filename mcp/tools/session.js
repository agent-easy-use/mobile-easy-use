import { connectParams } from '../../client/commands/session.js';
import { request } from '../../client/request.js';
import { requestWithServer } from '../../client/lifecycle.js';

const identifier = { type: 'string', minLength: 1 };
function object(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, required, additionalProperties: false };
}

const listSessions = {
  name: 'list',
  description: 'List shared MEU sessions on the running backend, including sessions opened by the CLI.',
  inputSchema: object({}),
  async run(port) {
    const response = await request(port, 'session.list', {});
    return { ...response, result: { sessions: response.result } };
  },
};

const connect = {
  name: 'connect',
  description: 'Connect to a prepared App endpoint or reuse its session. Returns sessionId and reused.',
  inputSchema: object(
    {
      platform: { type: 'string', enum: ['android', 'ios'] },
      device: identifier,
      app: identifier,
      endpoint: {
        anyOf: [
          { type: 'string', minLength: 1 },
          object({ host: identifier, port: { type: 'integer', minimum: 1, maximum: 65535 } }, ['port']),
        ],
      },
      progress: { type: 'boolean' },
      'no-progress': { type: 'boolean' },
    },
    ['platform', 'device', 'app', 'endpoint']
  ),
  async run(port, args) {
    let endpoint = args.endpoint;
    if (typeof endpoint === 'object') {
      const host = endpoint.host ?? '127.0.0.1';
      endpoint = host.includes(':') ? `[${host}]:${endpoint.port}` : `${host}:${endpoint.port}`;
    }
    let target;
    try {
      target = connectParams({ ...args, endpoint });
    } catch (error) {
      return { ok: false, error: { code: 'INVALID_ARGUMENT', message: error.message } };
    }
    const progress = !args['no-progress'] && (args.progress || args.platform === 'ios');
    const onProgress = progress ? (update) => process.stderr.write(JSON.stringify(update) + '\n') : undefined;
    const response = await requestWithServer(port, 'session.connect', target, 360000, onProgress);
    if (!response.ok) return response;
    const { state, busy, ...connection } = response.result;
    return { ...response, result: connection };
  },
};

const close = {
  name: 'close',
  description: 'Close the specified shared session for all clients, including the CLI.',
  inputSchema: object({ session: { type: 'string', pattern: '\\S' } }, []),
  async run(port, { session }) {
    const response = await requestWithServer(port, 'session.close', { sessionId: session });
    return { ...response, result: { closed: response.result } };
  },
};

const actions = { connect, list: listSessions, close };
export const session = {
  name: 'session',
  description: 'Connect, list or close shared App sessions. Closing affects all clients using that session.',
  inputSchema: {
    type: 'object',
    oneOf: Object.entries(actions).map(([action, tool]) => ({
      ...tool.inputSchema,
      properties: { action: { const: action }, ...tool.inputSchema.properties },
      required: ['action', ...tool.inputSchema.required],
    })),
  },
  run(port, { action, ...args }) {
    return actions[action].run(port, args);
  },
};
