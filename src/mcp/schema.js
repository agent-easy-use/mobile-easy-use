import { callbackSyntax } from '../help/javascript.js';

const identifier = { type: 'string', minLength: 1 };
export const jsHelp = 'Run "meu help js" for APIs, examples and type declarations.';

export function callbackModule(signature) {
  return {
    type: 'string',
    pattern: '\\S',
    description: [signature, callbackSyntax, jsHelp].join(' '),
  };
}

export const condition = {
  type: 'string',
  pattern: '\\S',
  description: 'iOS: LLDB expression. Android: synchronous ({ get }) => boolean, supplied as inline default export or ./file.js[#export]. ' + jsHelp,
};
export const locator = {
  anyOf: [identifier, { type: 'array', minItems: 1, items: identifier }],
  description: 'Android R.id.name or android.R.id.name, iOS accessibility identifier, a temporary meuId from inspect.ui.tree (e.g. "meuId::12"), or an array of platform UI path steps. Use meuId only in the current session. Run "meu help target" for syntax and examples.',
};
export const states = ['exists', 'visible', 'hidden', 'focused', 'enabled'];
const session = { type: 'string', pattern: '\\S', description: 'Session ID from session.list. Omit when exactly one session is ready.' };

export function sessionArguments(properties, required = Object.keys(properties)) {
  return {
    type: 'object',
    properties: { session, ...properties },
    required,
    additionalProperties: false,
  };
}
