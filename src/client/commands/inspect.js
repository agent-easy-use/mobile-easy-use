import { sourceLocation } from './source-location.js';
import { methodDefinition } from './method-definition.js';
import { uiParams } from './inspect-ui.js';

const methodFlags = [
  'class',
  'method',
  'argument-types',
  'selector',
  'stack',
  'filter-js',
  'enter-js',
  'leave-js',
];
const sourceFlags = ['file', 'line', 'condition', 'capture', 'capture-js', 'stack'];
const actionFlags = new Map([
  ['log', ['tag']],
  ['method', methodFlags],
  ['source', sourceFlags],
  ['ui', ['target', 'depth', 'space', 'in-window']],
  ['current', []],
  ['stop', []],
]);
export function buildCommand({ action, operation, watchId, ...values }) {
  if (values.session !== undefined && !values.session.trim()) throw new Error('--session must not be empty');
  const command = { name: 'inspect', action };
  const allowed = actionFlags.get(action);
  if (!allowed) throw new Error('Invalid inspect arguments');
  for (const key of Object.keys(values)) {
    if (!['session', 'port', ...allowed].includes(key))
      throw new Error('Unexpected --' + key + ' for inspect ' + action);
  }
  if (values.stack !== undefined) {
    command.stack = Number(values.stack);
    if (!/^\d+$/.test(values.stack) || !Number.isSafeInteger(command.stack))
      throw new Error('--stack requires a non-negative integer');
  }
  if (action === 'ui') {
    Object.assign(command, uiParams(values, operation));
  } else if (action === 'method') {
    command.definition = methodDefinition(values);
    if (values['filter-js'] !== undefined) command.filterJs = values['filter-js'];
    if (values['enter-js'] !== undefined) command.enterJs = values['enter-js'];
    if (values['leave-js'] !== undefined) command.leaveJs = values['leave-js'];
  } else if (action === 'source') {
    command.definition = sourceLocation(values);
    if (command.stack > 0x7fffffff) throw new Error('--stack exceeds the platform limit');
    if (values.condition !== undefined) {
      if (!values.condition.trim()) throw new Error('--condition must not be empty');
      command.condition = values.condition;
    }
    if (values.capture !== undefined && values['capture-js'] !== undefined)
      throw new Error('Choose --capture or --capture-js');
    if (values.capture !== undefined) {
      const capture = values.capture;
      if (
        !capture ||
        typeof capture !== 'object' ||
        Array.isArray(capture) ||
        !Object.values(capture).every((v) => typeof v === 'string' && v.trim())
      ) {
        throw new Error('--capture requires a JSON object mapping output names to variables or expressions');
      }
      command.capture = capture;
    }
    if (values['capture-js'] !== undefined) {
      command.captureJs = values['capture-js'];
    }
  } else if (action === 'log') {
    if (!values.tag?.length || values.tag.some((tag) => !tag.length || tag.includes('\0'))) {
      throw new Error('Provide at least one non-empty --tag without NUL');
    }
    command.tags = values.tag;
  } else if ((action === 'current' || action === 'stop') && watchId.trim()) {
    command.watchId = watchId;
  } else {
    throw new Error('Invalid inspect arguments');
  }
  const hasCallbacks = command.condition !== undefined || Object.keys(command).some(key => key.endsWith('Js'));
  return { sessionId: values.session, command, ...(hasCallbacks ? { cwd: process.cwd() } : {}) };
}

export { actionFlags };
