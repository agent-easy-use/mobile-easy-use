import { parseTarget } from '../target.js';
import { buildCommand, actionFlags } from '../../client/commands/inspect.js';
import { uiOptions, uiHelp } from './ui.js';

export const summary = 'Read UI state or watch logs, methods, and source lines.';
export const method = 'execCommand';
export const allowPositionals = true;
export const options = {
  ...uiOptions,
  ...Object.fromEntries(
    [...new Set([...actionFlags.values()].flat())].map((key) => [key, { type: 'string' }])
  ),
  'in-window': { type: 'boolean' },
  session: { type: 'string' },
  tag: { type: 'string', multiple: true },
};
export const help = `Usage: meu inspect log --tag <tag> [--tag <tag> ...] [--session <id>]
       meu inspect method --class <name> (--method <name> [--argument-types <JSON-array>] | --selector=<selector>)
           [--stack <depth>] [--filter-js <module>] [--enter-js <module>] [--leave-js <module>] [--session <id>]
       meu inspect source --file <source-file>
           --line <n> [--capture <JSON-object> | --capture-js <module>] [--condition <Android-module-or-iOS-expression>] [--stack <depth>] [--session <id>]
       ${uiHelp}
       meu inspect current <watchId> [--session <id>]
       meu inspect stop <watchId> [--session <id>]

Options ending in -js use a synchronous function exported by an ES module.
  Inline module: 'export default value => value === 42'
  Module file:   ./hooks.js uses its default export, ./hooks.js#matches uses its named export matches.
Android --condition accepts the same forms. On iOS, --condition takes an LLDB expression.
For guidance on writing JavaScript for MEU, run: meu help js

log      Start watching exact tags and return a session-scoped watchId.
         Android matches liblog tags. iOS matches [tag] prefixes in NSLog messages.
         On both platforms pass --tag MEU.ApiDemo without brackets.
method   Watch a Java method or an Objective-C selector (e.g. --selector='- single:').
         filter(...args) selects calls. enter({receiver, args}) and leave({receiver, args, result, exception})
         return named JSON fields. All callbacks are synchronous. Stack depth defaults to 0.
source   Watch a source line. Without --capture each matching hit still records time and thread.
         Android: --capture '{"value":"local"}' reads a variable; --condition 'export default ({ get }) => get("input") === 2'.
         --capture-js 'export default () => ({ doubled: ({ get }) => get("input") * 2 })' computes JSON fields.
         iOS: --capture '{"value":"price + 1"}' and --condition 'input == 10' use LLDB expressions.
         --stack defaults to 0; iOS accepts up to 256 frames.
current  Return all records since the watch started, without clearing them.
stop     Release the watchId and return the final snapshot.`;

export function params(values, positionals) {
  const [action, argument] = positionals;
  const input = { ...values, action };
  const takesArgument = ['ui', 'current', 'stop'].includes(action);
  if (positionals.length !== (takesArgument ? 2 : 1)) throw new Error(help);
  if (action === 'ui') input.operation = argument;
  else if (takesArgument) input.watchId = argument;
  if (values.target !== undefined) input.target = parseTarget(values.target, action, false);
  if (values['argument-types'] !== undefined) input['argument-types'] = JSON.parse(values['argument-types']);
  if (values['capture'] !== undefined) input['capture'] = JSON.parse(values['capture']);
  return buildCommand(input);
}
