const identifier = { type: 'string', minLength: 1 };
export const jsHelp = 'Call help with {"topic":"js"} for examples, MEU and Frida APIs, and local type declarations.';

export function callbackModule(signature) {
  return {
    type: 'string',
    pattern: '\\S',
    description: 'Supply an ES module exporting a synchronous callback. Inline source must provide a default export. For files, ./hooks.js uses the default export and ./hooks.js#matches selects the named export matches. ' + signature + ' ' + jsHelp,
  };
}

export const condition = {
  type: 'string',
  pattern: '\\S',
  description: 'iOS: LLDB expression. Android: synchronous ({ get }) => boolean, supplied as inline default export or ./file.js[#export]. ' + jsHelp,
};
export const locator = {
  anyOf: [identifier, { type: 'array', minItems: 1, items: identifier }],
  description: 'Android R.id.name, iOS accessibility identifier, or an array of platform UI path steps. Call help with {"topic":"target"} for target syntax and examples.',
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
