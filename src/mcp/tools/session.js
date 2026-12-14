import * as help from '../../help/session.js';
import { connectParams, listSessions as readSessions } from '../../client/commands/session.js';
import { requestWithServer } from '../../client/lifecycle.js';

const selectSessionHint = 'With multiple ready sessions, pass the returned sessionId as "session" in subsequent calls.';
const identifier = { type: 'string', minLength: 1 };
function object(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, required, additionalProperties: false };
}

export const listSessions = {
  name: 'session.list',
  description: `${help.list.summary} Returns { sessions }. ${help.list.result} ${selectSessionHint}`,
  inputSchema: object({}),
  async run(port) {
    const response = await readSessions(port);
    if (!response.ok) return response;
    return { ...response, result: { sessions: response.result } };
  },
};

export const connectSession = {
  name: 'session.connect',
  description: `${help.connect.summary} Returns sessionId and reused. ${selectSessionHint} ${help.connect.result}`,
  inputSchema: object(
    {
      platform: { type: 'string', enum: ['android', 'ios'] },
      device: { ...identifier, description: help.connect.device },
      app: { ...identifier, description: help.connect.app },
      endpoint: {
        description: `${help.connect.endpoint} The object form defaults host to 127.0.0.1.`,
        anyOf: [
          { type: 'string', minLength: 1 },
          object({ host: identifier, port: { type: 'integer', minimum: 1, maximum: 65535 } }, ['port']),
        ],
      },
      progress: { type: 'boolean', description: help.connect.progress },
      'no-progress': { type: 'boolean', description: 'Disable connection progress.' },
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

export const closeSession = {
  name: 'session.close',
  description: `${help.close.summary} Returns { closed }: ${help.close.result}`,
  inputSchema: object({ session: { type: 'string', pattern: '\\S', description: help.close.session } }, []),
  async run(port, { session }) {
    const response = await requestWithServer(port, 'session.close', { sessionId: session });
    return { ...response, result: { closed: response.result } };
  },
};
