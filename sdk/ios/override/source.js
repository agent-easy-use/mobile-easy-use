import { prepareSourceHook, attachSourceHook, matchesCondition } from '../common/debugger/source.js';
import { readVariable } from '../common/debugger/values.js';
import { prepareWrite } from '../common/debugger/write.js';
import { safeEmit, errorMessage } from '../common/reporting.js';

export async function source(definition, overrides, earlyReturn) {
  if (earlyReturn !== undefined) throw new Error('Source early return requires Android');
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides) || !Object.keys(overrides).length) {
    throw new TypeError('Expected a non-empty local variable mapping');
  }
  const { condition } = definition;
  if (definition.kind && definition.kind !== 'source') throw new Error('iOS source overrides require a file and line');
  if (condition !== undefined && typeof condition !== 'function') throw new TypeError('Expected a condition callback');
  for (const fn of [condition, ...Object.values(overrides)]) {
    if (typeof fn === 'function' && Object.prototype.toString.call(fn) !== '[object Function]') {
      throw new TypeError('Source callbacks must be synchronous');
    }
  }
  const target = await prepareSourceHook(definition);
  const writes = Object.entries(overrides).map(([name, value]) => prepareWrite(target, name, value));
  return attachSourceHook(target.pc, context => applyOverrides(context, target.variables, writes, definition));
}

// Evaluate the condition and apply writes synchronously while the thread's
// registers and stack are available. For BL, the callback runs at callee
// entry, after the branch. get() expires when this callback returns.
function applyOverrides(context, variables, writes, { file, line, condition }) {
  let active = true;
  const get = name => {
    if (!active) throw new Error('get is only valid during this source hit');
    return readVariable(context, variables, name);
  };
  try {
    if (condition && !matchesCondition(condition, get)) return;
    // Read from the live frame so later callbacks see earlier writes.
    for (const write of writes) write(context, get);
  } catch (error) {
    safeEmit('override.callback_error', { file, line, message: errorMessage(error) });
  } finally {
    active = false;
  }
}
