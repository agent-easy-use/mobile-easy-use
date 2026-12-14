import { input as inputHelp } from '../../help/drive.js';
import { requestWithServer } from '../../client/lifecycle.js';
import { buildCommand } from '../../client/commands/drive.js';
import { locator, states, sessionArguments } from '../schema.js';

const point = {
  type: 'object',
  properties: { x: { type: 'number', minimum: 0 }, y: { type: 'number', minimum: 0 } },
  required: ['x', 'y'],
  additionalProperties: false,
};
const ms = { type: 'integer', minimum: 1, maximum: 2147483647 };

const target = { anyOf: [locator, point] };
export const drive = {
  name: 'drive',
  description:
    'Perform a UI action in a shared session. Gestures accept an identifier, path or screen point. Wait polls an identifier or path.',
  inputSchema: {
    type: 'object',
    oneOf: [
      sessionArguments({ action: { enum: ['click', 'long-press'] }, target }),
      sessionArguments({ action: { const: 'input', description: inputHelp.summary }, target, text: { type: 'string', description: inputHelp.text } }),
      sessionArguments({
        action: { const: 'scroll' },
        target,
        direction: { enum: ['up', 'down', 'left', 'right'] },
      }),
      sessionArguments(
        {
          action: { const: 'wait' },
          target: locator,
          state: { enum: states },
          'timeout-ms': ms,
          'interval-ms': ms,
        },
        ['action', 'target', 'state']
      ),
    ],
  },
  async run(port, options) {
    const params = buildCommand(options);
    const response = await requestWithServer(port, 'execCommand', params, params.command.timeoutMs);
    if (!response.ok) return response;
    if (response.result?.ok === false) return { ok: false, error: response.result.error };
    return { ok: true, result: { result: response.result } };
  },
};
