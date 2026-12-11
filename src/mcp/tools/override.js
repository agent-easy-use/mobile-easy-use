import { requestWithServer } from '../../client/lifecycle.js';
import { buildCommand } from '../../client/commands/override.js';
import { callbackModule, condition, sessionArguments } from '../schema.js';

const identifier = { type: 'string', pattern: '\\S' };
const replacement = { return: {}, 'return-js': callbackModule('Compute the replacement return value from the method arguments.'), 'filter-js': callbackModule('Select calls to replace with (...args) => boolean.') };

export const override = {
  name: 'override',
  description:
    'Override methods, Android static fields or source-line values. List or remove active overrides.',
  inputSchema: {
    type: 'object',
    oneOf: [
      sessionArguments(
        {
          action: { const: 'method' },
          class: identifier,
          method: identifier,
          'argument-types': { type: 'array', items: identifier },
          ...replacement,
        },
        ['action', 'class', 'method']
      ),
      sessionArguments(
        {
          action: { const: 'method' },
          class: identifier,
          selector: identifier,
          ...replacement,
        },
        ['action', 'class', 'selector']
      ),
      sessionArguments(
        {
          action: { const: 'field' },
          class: identifier,
          field: identifier,
          value: {},
          'value-js': callbackModule('Android: compute the field value once at installation, with no arguments.'),
        },
        ['action', 'class', 'field']
      ),
      sessionArguments(
        {
          action: { const: 'source' },
          file: identifier,
          line: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
          values: { type: 'object' },
          'value-js': callbackModule('Android: return a local-variable mapping once at installation, with no arguments.'),
          'early-return': {
            type: 'string',
            description: 'Android JSON text or iOS native expression, matching the CLI flag.',
          },
          'early-return-js': callbackModule('Android: compute the early return value from ({ get }) after local writes.'),
          condition,
        },
        ['action', 'file', 'line']
      ),
      sessionArguments({ action: { const: 'list' } }),
      sessionArguments({ action: { const: 'remove' }, overrideId: { type: 'string', pattern: '\\S' } }),
    ],
  },
  async run(port, { action, overrideId, ...values }) {
    let params;
    try {
      params = buildCommand({ ...values, action, overrideId });
    } catch (error) {
      return { ok: false, error: { code: 'INVALID_ARGUMENT', message: error.message } };
    }
    const response = await requestWithServer(port, 'execCommand', params);
    if (response.ok && action === 'list') {
      return { ok: true, result: { overrides: response.result } };
    }
    return response;
  },
};
