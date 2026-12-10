const identifier = { type: 'string', minLength: 1 };
export const callbackModule = {
  type: 'string',
  pattern: '\\S',
  description: 'Inline ES module exporting a synchronous default function, or a file reference such as ./hooks.js#onEnter. Omit #name to use the default export.',
};
export const condition = {
  ...callbackModule,
  description: 'Android: synchronous predicate module (inline default export or ./file.js[#export]) receiving { get }. iOS: LLDB expression.',
};
export const locator = {
  anyOf: [identifier, { type: 'array', minItems: 1, items: identifier }],
  description: 'Android R.id.name, iOS accessibility identifier, or an array of platform UI path steps.',
};
export const states = ['exists', 'visible', 'hidden', 'focused', 'enabled'];
const session = { type: 'string', pattern: '\\S' };

export function sessionArguments(properties, required = Object.keys(properties)) {
  return {
    type: 'object',
    properties: { session, ...properties },
    required,
    additionalProperties: false,
  };
}
