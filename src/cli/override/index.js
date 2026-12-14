import { buildCommand, methodFlags, fieldFlags, sourceFlags } from '../../client/commands/override.js';

export const summary = 'Temporarily change method results, field values, or source-line behavior.';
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

Options ending in -js use a synchronous function exported by an ES module.
  Inline module: 'export default value => value === 42'
  Module file:   ./hooks.js uses its default export, ./hooks.js#matches uses its named export matches.
Android --condition accepts the same forms. On iOS, --condition takes an LLDB expression.
For guidance on writing JavaScript for MEU, run: meu help js

method   --filter-js receives the method arguments and returns a boolean.
         --return-js receives the same arguments and returns the replacement value.
field    --value-js takes no arguments and returns the Android field value at installation.
source   On Android, --value-js takes no arguments and returns the local-variable mapping at installation.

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
