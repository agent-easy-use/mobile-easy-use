import { buildCommand, methodFlags, fieldFlags, sourceFlags } from '../../client/commands/override.js';

export const method = 'execCommand';
export const allowPositionals = true;
export const options = Object.fromEntries(
  ['session', 'class', ...methodFlags, ...fieldFlags, ...sourceFlags].map((key) => [key, { type: 'string' }])
);
export const help = `Usage: meu override method --class <name> (--method <name> [--argument-types <JSON-array>] | --selector <selector>)
           (--return <JSON> | --return-js <module>) [--filter-js <module>] [--session <id>]
       meu override field --class <Android-class> --field <name> (--value <JSON> | --value-js <module>) [--session <id>]
       meu override source --file <source-file> --line <n> [--values <JSON-object> | --value-js <module>]
           [--early-return <Android-JSON-or-iOS-expression> | --early-return-js <module>] [--condition <Android-module-or-iOS-expression>] [--session <id>]
       meu override list [--session <id>]
       meu override remove <overrideId> [--session <id>]

JS options accept inline ESM with a synchronous default function or ./file.js[#export].

override source --condition
  Android  Pass a synchronous JS function that receives { get } and returns a boolean.
           --condition 'export default ({ get }) => get("input") === 2'
  iOS      Pass a native expression that LLDB evaluates in the current stack frame.
           --condition 'input == 2'

override source requires a variable override, an early return, or both.
  Android  --early-return '40' returns a number; --early-return '"40"' returns a string.
           --early-return-js 'export default ({ get }) => get("local")' reads the local after any writes.
  iOS      --early-return 'price + 1' returns the result of the native expression.`;

export function params(values, positionals) {
  const [action, argument] = positionals;
  const input = { ...values, action };
  if (positionals.length !== (action === 'remove' ? 2 : 1)) throw new Error(help);
  if (action === 'remove') input.overrideId = argument;
  if (values['argument-types'] !== undefined) input['argument-types'] = JSON.parse(values['argument-types']);
  if (values['return'] !== undefined) input['return'] = JSON.parse(values['return']);
  if (values['value'] !== undefined) input['value'] = JSON.parse(values['value']);
  if (values['values'] !== undefined) input['values'] = JSON.parse(values['values']);
  return buildCommand(input);
}
