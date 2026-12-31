import { callbackSyntax } from '../../help/javascript.js';
import * as help from '../../help/override.js';
import { buildCommand } from '../../client/commands/override.js';
import { callbackModule, sessionArguments } from '../schema.js';

const identifier = { type: 'string', pattern: '\\S' };
const cleanup = `Save the returned overrideId. ${help.cleanup} Call override.remove with that ID in the same session.`;

function exactlyOne(a, b) {
  return { oneOf: [{ required: [a] }, { required: [b] }] };
}

function tool(action, description, inputSchema) {
  return {
    name: 'override.' + action,
    description,
    inputSchema,
    async run(client, options) {
      const params = buildCommand({ ...options, action });
      const response = await client.requestWithServer('execCommand', params);
      if (response.ok && action === 'list') return { ok: true, result: { overrides: response.result } };
      return response;
    },
  };
}

export const overrideTools = [
  tool('method', [help.method.summary, cleanup, callbackSyntax].join(' '), {
    ...sessionArguments({
      class: { ...identifier, description: 'Fully qualified Android class or Objective-C class name.' },
      method: { ...identifier, description: 'Android method name.' },
      'argument-types': { type: 'array', items: identifier, description: 'Android parameter types for selecting an overload. Use [] for no arguments.' },
      selector: { ...identifier, description: 'iOS Objective-C selector, including its prefix, e.g. "- itemCount".' },
      return: { description: 'Fixed JSON return value. ' + help.method.returnType },
      'return-js': callbackModule(help.method.returnJs + ' ' + help.method.returnType),
      'filter-js': callbackModule(help.method.filterJs + " Example for '- allowsCount:': export default count => count > 10"),
    }, ['class']),
    allOf: [exactlyOne('method', 'selector'), exactlyOne('return', 'return-js')],
    not: { required: ['selector', 'argument-types'] },
  }),
  tool('field', [help.field.summary, help.field.writes, help.field.threading, help.field.instances, 'For cleanup in a later call, return { overrideId } from the script.', cleanup, callbackSyntax].join(' '), {
    ...sessionArguments({
      class: { ...identifier, description: 'Fully qualified Android class name.' },
      field: { ...identifier, description: 'Static field name.' },
      value: { description: 'Fixed JSON field value. Choose value or value-js.' },
      'value-js': callbackModule(help.field.valueJs),
    }, ['class', 'field']),
    allOf: [exactlyOne('value', 'value-js')],
  }),
  tool('source', [help.source.summary, 'On iOS, parameters are read-only.', help.source.ownership, 'Verify the effect, then call override.remove with structuredContent.overrideId in the same session, even if the action fails.', callbackSyntax].join(' '), {
    ...sessionArguments({
      file: { ...identifier, description: 'Prefer an absolute path. Relative paths resolve from the MCP server working directory.' },
      line: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER, description: 'One-based line number in the source matching the running build.' },
      values: { type: 'object', description: 'Map local names to replacement values. iOS supports numbers, booleans, strings and selected Foundation objects.' },
      'value-js': callbackModule(help.source.valueJs),
      'early-return': { type: 'string', description: String.raw`On Android, pass JSON as text, e.g. {"early-return":"0"} for a number or {"early-return":"\"ok\""} for a string.` },
      'early-return-js': callbackModule('Android only. ' + help.source.earlyReturnJs),
      'condition-js': callbackModule('Return a boolean from ({ get }). Only true applies the override.'),
    }, ['file', 'line']),
    anyOf: ['values', 'value-js', 'early-return', 'early-return-js'].map(key => ({ required: [key] })),
    allOf: [{ not: { required: ['values', 'value-js'] } }, { not: { required: ['early-return', 'early-return-js'] } }],
  }),
  tool('list', help.list.summary + ' Returns an overrides array. ' + help.list.entries, sessionArguments({})),
  tool('remove', help.remove.summary + ' Returns the removed overrideId.', sessionArguments({
    overrideId: { ...identifier, description: help.remove.id },
  })),
];
