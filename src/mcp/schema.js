const identifier = { type: 'string', minLength: 1 };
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
