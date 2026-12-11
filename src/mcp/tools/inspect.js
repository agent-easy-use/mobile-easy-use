import { requestWithServer } from '../../client/lifecycle.js';
import { buildCommand } from '../../client/commands/inspect.js';
import { callbackModule, condition, locator, states, sessionArguments } from '../schema.js';

function uiOperation(properties, required = Object.keys(properties)) {
  return sessionArguments({ action: { const: 'ui' }, ...properties }, ['action', ...required]);
}
const identifier = { type: 'string', pattern: '\\S' };
const callbacks = {
  'filter-js': callbackModule('Select method calls with (...args) => boolean.'),
  'enter-js': callbackModule('Map ({ receiver, args }) to named JSON fields on entry.'),
  'leave-js': callbackModule('Map ({ receiver, args, result, exception }) to named JSON fields on exit.'),
};
const stack = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const tag = { type: 'string', minLength: 1, pattern: '^[^\\u0000]*$' };
const tags = { anyOf: [tag, { type: 'array', minItems: 1, items: tag }] };

export const inspect = {
  name: 'inspect',
  description:
    'Inspect UI state, trees, layout or screenshots with action ui. Start a tagged log, method-call or source-line watch, read its cumulative snapshot, or stop it and read the final snapshot. Use the sessionId that owns the watchId.',
  inputSchema: {
    type: 'object',
    oneOf: [
      uiOperation({ operation: { enum: states }, target: locator }),
      uiOperation(
        {
          operation: { const: 'tree' },
          target: locator,
          depth: { type: 'integer', minimum: 0, maximum: 64 },
        },
        ['operation', 'target']
      ),
      uiOperation(
        {
          operation: { const: 'layout' },
          target: locator,
          space: { enum: ['local', 'parent', 'window', 'screen'] },
        },
        ['operation', 'target']
      ),
      uiOperation({ operation: { const: 'screenshot' } }),
      uiOperation({ operation: { const: 'screenshot' }, target: locator, 'in-window': { type: 'boolean' } }, [
        'operation',
        'target',
      ]),
      sessionArguments({ action: { const: 'log' }, tag: tags }),
      sessionArguments(
        {
          action: { const: 'method' },
          class: identifier,
          method: identifier,
          'argument-types': { type: 'array', items: identifier },
          stack,
          ...callbacks,
        },
        ['action', 'class', 'method']
      ),
      sessionArguments(
        { action: { const: 'method' }, class: identifier, selector: identifier, stack, ...callbacks },
        ['action', 'class', 'selector']
      ),
      sessionArguments(
        {
          action: { const: 'source' },
          file: identifier,
          line: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
          stack: { ...stack, maximum: 2147483647 },
          condition,
          capture: { type: 'object', additionalProperties: identifier },
          'capture-js': callbackModule('Android: return a capture mapping at installation. Each entry is a local variable name or a synchronous ({ get }) callback.'),
        },
        ['action', 'file', 'line']
      ),
      sessionArguments({
        action: { enum: ['current', 'stop'] },
        watchId: { type: 'string', pattern: '\\S' },
      }),
    ],
  },
  async run(port, { session, action, ...options }) {
    const input = { ...options, session, action };
    if (input.tag !== undefined && !Array.isArray(input.tag)) input.tag = [input.tag];
    let params;
    try {
      params = buildCommand(input);
    } catch (error) {
      return { ok: false, error: { code: 'INVALID_ARGUMENT', message: error.message } };
    }
    const response = await requestWithServer(port, 'execCommand', params);
    if (!response.ok) return response;

    if (action === 'ui') {
      if (response.result?.ok === false) return { ok: false, error: response.result.error };
      return { ok: true, result: { result: response.result } };
    }

    // A failed snapshot can still contain records captured before the failure.
    const snapshot = response.result;
    if (snapshot.ok === false) return { ok: false, error: snapshot };
    return response;
  },
};
