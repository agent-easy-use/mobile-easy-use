import { codeLocation } from '../code-location.js';
import { uiOptions, uiHelp, uiParams } from './ui.js';
import { methodDefinition } from '../method-definition.js';

export const method = 'execCommand';
export const allowPositionals = true;
const methodFlags = ['class', 'method', 'argument-types', 'selector', 'stack', 'filter-js', 'enter-js', 'leave-js'];
const codeFlags = ['class', 'method', 'argument-types', 'file', 'line', 'condition', 'capture', 'capture-js', 'stack'];
const actionFlags = new Map([
  ['log', ['tag']],
  ['method', methodFlags],
  ['code', codeFlags],
  ['ui', Object.keys(uiOptions)],
  ['current', []],
  ['stop', []],
]);
export const options = {
  ...uiOptions,
  ...Object.fromEntries([...new Set([...methodFlags, ...codeFlags])].map(key => [key, { type: 'string' }])),
  session: { type: 'string' },
  tag: { type: 'string', multiple: true },
};
export const help = `Usage: meu inspect log --tag <tag> [--tag <tag> ...] [--session <id>]
       meu inspect method --class <name> (--method <name> [--argument-types <JSON-array>] | --selector=<selector>)
           [--stack <depth>] [--filter-js <fn>] [--enter-js <fn>] [--leave-js <fn>] [--session <id>]
       meu inspect code (--class <Android-class> --method <name> [--argument-types <JSON-array>] | --file <iOS-source-file>)
           --line <n> [--capture <JSON-object> | --capture-js <Android-sync-factory>] [--condition <predicate>] [--stack <depth>] [--session <id>]
       ${uiHelp}
       meu inspect current <watchId> [--session <id>]
       meu inspect stop <watchId> [--session <id>]

log      Start watching exact tags and return a session-scoped watchId.
         Android matches liblog tags. iOS matches [tag] prefixes in NSLog messages.
         On both platforms pass --tag MEU.ApiDemo without brackets.
method   Watch a Java method or an Objective-C selector (e.g. --selector='- single:').
         filter(...args) selects calls. enter({receiver, args}) and leave({receiver, args, result, exception})
         return named JSON fields. All callbacks are synchronous. Stack depth defaults to 0.
code     Watch a source line. Without --capture each matching hit still records time and thread.
         Android: --capture '{"value":"local"}' reads a variable; --condition '({ get }) => get("input") === 2'.
         --capture-js '() => ({ doubled: ({ get }) => get("input") * 2 })' computes JSON fields.
         iOS: --capture '{"value":"price + 1"}' and --condition 'input == 10' use LLDB expressions.
         --stack defaults to 0; iOS accepts up to 256 frames.
current  Return all records since the watch started, without clearing them.
stop     Release the watchId and return the final snapshot.`;

export function params(values, positionals) {
  const [action, watchId] = positionals;
  if (values.session !== undefined && !values.session.trim()) throw new Error('--session must not be empty');
  const command = { name: 'inspect', action };
  const allowed = actionFlags.get(action);
  if (!allowed) throw new Error(help);
  for (const key of Object.keys(values)) {
    if (!['session', 'port', ...allowed].includes(key)) throw new Error('Unexpected --' + key + ' for inspect ' + action);
  }
  if (values.stack !== undefined) {
    command.stack = Number(values.stack);
    if (!/^\d+$/.test(values.stack) || !Number.isSafeInteger(command.stack)) throw new Error('--stack requires a non-negative integer');
  }
  if (action === 'ui' && positionals.length === 2) {
    Object.assign(command, uiParams(values, positionals[1]));
  } else if (action === 'method' && positionals.length === 1) {
    command.definition = methodDefinition(values);
    if (values['filter-js'] !== undefined) command.filterJs = values['filter-js'];
    if (values['enter-js'] !== undefined) command.enterJs = values['enter-js'];
    if (values['leave-js'] !== undefined) command.leaveJs = values['leave-js'];
  } else if (action === 'code' && positionals.length === 1) {
    command.definition = codeLocation(values);
    const ios = command.definition.kind === 'source';
    if (command.stack > (ios ? 256 : 0x7fffffff)) throw new Error('--stack exceeds the platform limit');
    if (values.condition !== undefined) {
      if (!values.condition.trim()) throw new Error('--condition must not be empty');
      command.condition = values.condition;
    }
    if (values.capture !== undefined && values['capture-js'] !== undefined) throw new Error('Choose --capture or --capture-js');
    if (values.capture !== undefined) {
      const capture = JSON.parse(values.capture);
      if (!capture || typeof capture !== 'object' || Array.isArray(capture) ||
          !Object.values(capture).every(v => typeof v === 'string' && v.trim())) {
        throw new Error('--capture requires a JSON object mapping output names to variables or expressions');
      }
      command.capture = capture;
    }
    if (values['capture-js'] !== undefined) {
      if (ios) throw new Error('--capture-js requires an Android code location');
      command.captureJs = values['capture-js'];
    }
  } else if (action === 'log' && positionals.length === 1) {
    if (!values.tag?.length || values.tag.some(tag => !tag.length || tag.includes('\0'))) {
      throw new Error('Provide at least one non-empty --tag without NUL');
    }
    command.tags = values.tag;
  } else if ((action === 'current' || action === 'stop') && positionals.length === 2 && watchId.trim()) {
    command.watchId = watchId;
  } else {
    throw new Error(help);
  }
  return { sessionId: values.session, command };
}
