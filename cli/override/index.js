import { resolve } from 'node:path';

export const method = 'execCommand';
export const allowPositionals = true;
const methodFlags = ['method', 'selector', 'argument-types', 'return', 'return-js', 'filter-js'];
const fieldFlags = ['field', 'value', 'value-js'];
const codeFlags = ['file', 'line', 'values', 'condition', 'early-return', 'early-return-js'];
export const options = Object.fromEntries(['session', 'class', ...methodFlags, ...fieldFlags, ...codeFlags].map(key => [key, { type: 'string' }]));
export const help = `Usage: meu override method --class <name> (--method <name> [--argument-types <JSON-array>] | --selector <selector>)
           (--return <JSON> | --return-js <sync-function>) [--filter-js <sync-function>] [--session <id>]
       meu override field --class <Android-class> --field <name> (--value <JSON> | --value-js <sync-function>) [--session <id>]
       meu override code --class <Android-class> --method <name> [--argument-types <JSON-array>] --line <n> [--values <JSON-object> | --value-js <sync-map-factory>] [--early-return <JSON> | --early-return-js <sync-function>] [--condition <sync-JS-function>] [--session <id>]
       meu override code --file <iOS-source-file> --line <n> [--values <JSON-object>] [--early-return <LLDB-expression>] [--condition <LLDB-expression>] [--session <id>]
       meu override list [--session <id>]
       meu override remove <overrideId> [--session <id>]

override code --condition
  Android  Pass a synchronous JS function that receives { get } and returns a boolean.
           --condition '({ get }) => get("input") === 2'
  iOS      Pass a native expression that LLDB evaluates in the current stack frame.
           --condition 'input == 2'

override code requires a variable override, an early return, or both.
  Android  --early-return '40' returns a number; --early-return '"40"' returns a string.
           --early-return-js '({ get }) => get("local")' reads the local after any writes.
  iOS      --early-return 'price + 1' returns the result of the native expression.`;

function argumentTypes(source) {
  const types = JSON.parse(source);
  if (!Array.isArray(types) || !types.every(t => typeof t === 'string' && t.trim())) throw new Error('Expected an array of argument type names');
  return types;
}

function codeParams(values) {
  const line = Number(values.line);
  if (!/^\d+$/.test(values.line) || !Number.isSafeInteger(line) || line < 1) throw new Error('--line requires a positive integer');
  let definition;
  if (values.file !== undefined) {
    if (!values.file.trim() || ['class', 'method', 'argument-types'].some(k => values[k] !== undefined)) throw new Error('Use --file alone with --line for an iOS location');
    if (values['value-js'] !== undefined) throw new Error('--value-js requires an Android code location');
    if (values['early-return-js'] !== undefined) throw new Error('--early-return-js requires an Android code location');
    definition = { kind: 'source', file: resolve(values.file), line };
  } else {
    if (!values.class?.trim() || !values.method?.trim()) throw new Error('Provide --class and --method for an Android location');
    definition = { className: values.class, method: values.method, fileLine: line };
    if (values['argument-types'] !== undefined) definition.argumentTypes = argumentTypes(values['argument-types']);
  }
  const command = { definition };
  if (values.values !== undefined && values['value-js'] !== undefined) throw new Error('Choose --values or --value-js');
  if (values['early-return'] !== undefined && values['early-return-js'] !== undefined) throw new Error('Choose --early-return or --early-return-js');
  if (values.values !== undefined) command.values = JSON.parse(values.values);
  if (values['value-js'] !== undefined) command.valueJs = values['value-js'];
  if (values['early-return'] !== undefined) {
    command.earlyReturn = values.file === undefined ? JSON.parse(values['early-return']) : values['early-return'];
  }
  if (values['early-return-js'] !== undefined) command.earlyReturnJs = values['early-return-js'];
  if (command.values === undefined && command.valueJs === undefined && command.earlyReturn === undefined && command.earlyReturnJs === undefined) {
    throw new Error('Provide a variable override or an early return');
  }
  if (values.condition !== undefined) {
    if (!values.condition.trim()) throw new Error('--condition must not be empty');
    command.condition = values.condition;
  }
  return command;
}

export function params(values, positionals) {
  const [action, overrideId] = positionals;
  const command = { name: 'override', action };
  if (values.session !== undefined && !values.session.trim()) throw new Error('--session must not be empty');
  if (action !== 'code' && codeFlags.some(k => values[k] !== undefined)) throw new Error('Code options require override code');
  if (action === 'code' && positionals.length === 1) {
    if (['selector', 'return', 'return-js', 'filter-js', 'field', 'value'].some(k => values[k] !== undefined)) throw new Error(help);
    Object.assign(command, codeParams(values));
  } else if (action === 'method' && positionals.length === 1) {
    if (fieldFlags.some(key => values[key] !== undefined)) throw new Error('Field options require override field');
    if (!values.class?.trim()) throw new Error('--class is required');
    if ((values.method === undefined) === (values.selector === undefined) || !(values.method ?? values.selector)?.trim()) throw new Error('Provide --method or --selector');
    const definition = { className: values.class };
    if (values.method) definition.method = values.method;
    else definition.selector = values.selector;
    if (values['argument-types'] !== undefined) {
      if (!definition.method) throw new Error('--argument-types requires --method');
      definition.argumentTypes = argumentTypes(values['argument-types']);
    }
    command.definition = definition;
    if ((values.return === undefined) === (values['return-js'] === undefined)) throw new Error('Provide exactly one of --return and --return-js');
    if (values.return !== undefined) command.returnValue = JSON.parse(values.return);
    else command.returnJs = values['return-js'];
    if (values['filter-js'] !== undefined) command.filterJs = values['filter-js'];
  } else if (action === 'field' && positionals.length === 1) {
    if (methodFlags.some(key => values[key] !== undefined)) throw new Error('Method options require override method');
    if (!values.class?.trim() || !values.field?.trim()) throw new Error('--class and --field are required');
    if ((values.value === undefined) === (values['value-js'] === undefined)) throw new Error('Provide exactly one of --value and --value-js');
    command.definition = { className: values.class, field: values.field };
    if (values.value !== undefined) command.value = JSON.parse(values.value);
    else command.valueJs = values['value-js'];
  } else {
    if (['class', ...methodFlags, ...fieldFlags].some(key => values[key] !== undefined)) throw new Error(help);
    if (action === 'remove' && positionals.length === 2 && overrideId.trim()) command.overrideId = overrideId;
    else if (action !== 'list' || positionals.length !== 1) throw new Error(help);
  }
  return { sessionId: values.session, command };
}
