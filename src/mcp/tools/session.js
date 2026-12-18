import { deviceHint, guideDeviceError } from '../../help/device.js';
import * as help from '../../help/session.js';
import { connectParams, listSessions as readSessions } from '../../client/commands/session.js';

const selectSessionHint = 'With multiple ready sessions, pass the returned sessionId as "session" in subsequent calls.';
const identifier = { type: 'string', minLength: 1 };
function object(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, required, additionalProperties: false };
}

export const listSessions = {
  name: 'session.list',
  description: `${help.list.summary} Returns { sessions }. ${help.list.result} ${selectSessionHint}`,
  inputSchema: object({}),
  async run(client) {
    const response = await readSessions(client);
    if (!response.ok) return response;
    return { ...response, result: { sessions: response.result } };
  },
};

export const connectSession = {
  name: 'session.connect',
  description: `${help.connect.summary} ${deviceHint.mcp} Returns sessionId and reused. ${selectSessionHint} ${help.connect.result}`,
  inputSchema: object(
    {
      platform: { type: 'string', enum: ['android', 'ios'] },
      device: { ...identifier, description: help.connect.device },
      app: { ...identifier, description: help.connect.app },
      progress: { type: 'boolean', description: help.connect.progress },
      'no-progress': { type: 'boolean', description: 'Disable connection progress.' },
    },
    ['platform', 'app']
  ),
  async run(client, args) {
    let target;
    try {
      target = connectParams(args);
    } catch (error) {
      return { ok: false, error: { code: 'INVALID_ARGUMENT', message: error.message } };
    }
    const progress = !args['no-progress'] && (args.progress || args.platform === 'ios');
    const onProgress = progress ? (update) => process.stderr.write(JSON.stringify(update) + '\n') : undefined;
    const response = await client.requestWithServer('session.connect', target, 360000, onProgress);
    if (!response.ok) return guideDeviceError(response, 'mcp');
    const { state, busy, ...connection } = response.result;
    return { ...response, result: connection };
  },
};

export const closeSession = {
  name: 'session.close',
  description: `${help.close.summary} Returns { closed }: ${help.close.result}`,
  inputSchema: object({ session: { type: 'string', pattern: '\\S', description: help.close.session } }, []),
  async run(client, { session }) {
    const response = await client.requestWithServer('session.close', { sessionId: session });
    return { ...response, result: { closed: response.result } };
  },
};
