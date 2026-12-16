import { sourceLocation } from './source-location.js';
import { methodDefinition } from './method-definition.js';

const methodFlags = ['method', 'selector', 'argument-types', 'return', 'return-js', 'filter-js'];
const fieldFlags = ['field', 'value', 'value-js'];
const sourceFlags = ['file', 'line', 'values', 'condition', 'early-return', 'early-return-js'];
function sourceParams(values) {
  const command = { definition: sourceLocation(values) };
  if (values.values !== undefined && values['value-js'] !== undefined)
    throw new Error('Choose --values or --value-js');
  if (values['early-return'] !== undefined && values['early-return-js'] !== undefined)
    throw new Error('Choose --early-return or --early-return-js');
  if (values.values !== undefined) command.values = values.values;
  if (values['value-js'] !== undefined) command.valueJs = values['value-js'];
  if (values['early-return'] !== undefined) {
    command.earlyReturn = values['early-return'];
  }
  if (values['early-return-js'] !== undefined) command.earlyReturnJs = values['early-return-js'];
  if (
    command.values === undefined &&
    command.valueJs === undefined &&
    command.earlyReturn === undefined &&
    command.earlyReturnJs === undefined
  ) {
    throw new Error('Provide a variable override or an early return');
  }
  if (values.condition !== undefined) {
    if (!values.condition.trim()) throw new Error('--condition must not be empty');
    command.condition = values.condition;
  }
  return command;
}

export function buildCommand({ action, overrideId, ...values }) {
  const command = { name: 'override', action };
  if (values.session !== undefined && !values.session.trim()) throw new Error('--session must not be empty');
  if (action !== 'source' && sourceFlags.some((k) => values[k] !== undefined))
    throw new Error('Source options require override source');
  if (action === 'source') {
    const allowed = [...sourceFlags, 'value-js', 'session', 'port'];
    for (const key of Object.keys(values)) {
      if (!allowed.includes(key)) throw new Error('Unexpected --' + key + ' for override source');
    }
    Object.assign(command, sourceParams(values));
  } else if (action === 'method') {
    if (fieldFlags.some((key) => values[key] !== undefined))
      throw new Error('Field options require override field');
    command.definition = methodDefinition(values);
    if ((values.return === undefined) === (values['return-js'] === undefined))
      throw new Error('Provide exactly one of --return and --return-js');
    if (values.return !== undefined) command.returnValue = values.return;
    else command.returnJs = values['return-js'];
    if (values['filter-js'] !== undefined) command.filterJs = values['filter-js'];
  } else if (action === 'field') {
    if (methodFlags.some((key) => values[key] !== undefined))
      throw new Error('Method options require override method');
    if (!values.class?.trim() || !values.field?.trim()) throw new Error('--class and --field are required');
    if ((values.value === undefined) === (values['value-js'] === undefined))
      throw new Error('Provide exactly one of --value and --value-js');
    command.definition = { className: values.class, field: values.field };
    if (values.value !== undefined) command.value = values.value;
    else command.valueJs = values['value-js'];
  } else {
    if (['class', ...methodFlags, ...fieldFlags].some((key) => values[key] !== undefined))
      throw new Error('Invalid override arguments');
    if (action === 'remove' && overrideId.trim()) command.overrideId = overrideId;
    else if (action !== 'list') throw new Error('Invalid override arguments');
  }
  const hasCallbacks = command.condition !== undefined || Object.keys(command).some(key => key.endsWith('Js'));
  return { sessionId: values.session, command, ...(hasCallbacks ? { cwd: process.cwd() } : {}) };
}

export { methodFlags, fieldFlags, sourceFlags };
