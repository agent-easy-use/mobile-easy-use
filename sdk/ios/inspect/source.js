import { currentThreadName } from '../common/thread.js';
import { readVariable } from '../common/debugger/values.js';
import { prepareSourceHook, attachSourceHook, matchesCondition } from '../common/debugger/source.js';

const MAX_RECORDS = 10000;

function readStack(context, depth, pc, method, { file, line }) {
  // Use the exact watch location for the top frame. Caller PCs are
  // return addresses, one arm64 instruction past the call site.
  const callers = Thread.backtrace(context, Backtracer.ACCURATE).slice(1, depth);
  return [pc, ...callers.map(a => a.sub(4))].map((address, index) => {
    const symbol = DebugSymbol.fromAddress(address);
    return {
      module: symbol.moduleName ?? null,
      function: (index === 0 && method) || symbol.name || null,
      fileName: (index === 0 && file) || symbol.fileName || null,
      lineNumber: (index === 0 && line) || symbol.lineNumber || null,
    };
  });
}

// Capture callbacks run synchronously on the hitting thread. Only get expires
// after the hit; captured native wrappers must survive snapshot copies.
async function watch(definition, options = {}) {
  const { condition } = definition;
  const sync = fn => typeof fn === 'function' && Object.prototype.toString.call(fn) === '[object Function]';
  if (condition !== undefined && !sync(condition)) throw new TypeError('Expected a synchronous condition callback');
  const { capture, stack = 0 } = options;
  if (!Number.isInteger(stack) || stack < 0 || stack > 256) throw new TypeError('Expected an integer stack depth from 0 to 256');
  const entries = Object.entries(capture ?? {});
  if (capture !== undefined && (!capture || typeof capture !== 'object' || Array.isArray(capture)
      || entries.some(([, value]) => !(typeof value === 'string' && value.trim()) && !sync(value)))) {
    throw new TypeError('Expected a capture map of variable names or synchronous callbacks');
  }
  const { pc, method, variables } = await prepareSourceHook(definition);
  const location = { status: 'bound', method: method ?? definition.address };
  let closed = false, sequence = 0, failure = null;
  let removed = false;
  const records = [];
  const message = error => String(error?.message ?? error);
  const fail = (hitNumber, stage, error, field) => {
    const text = message(error);
    failure ??= `${stage}${field === undefined ? '' : ` ${field}`}, hit h${hitNumber}: ${text}`;
  };
  const onHit = context => {
    if (closed) return;
    const values = new Map();
    let active = true, record;
    const get = name => {
      if (!active) throw new Error('get is only valid during this source hit');
      if (!values.has(name)) values.set(name, readVariable(context, variables, name));
      return values.get(name);
    };
    try {
      if (condition) {
        try {
          if (!matchesCondition(condition, get)) return;
        } catch (error) { failure ??= `condition: ${message(error)}`; return; }
      }
      if (sequence >= MAX_RECORDS) {
        failure ??= 'Code capture limit reached';
        return;
      }
      const hitNumber = ++sequence;
      record = {
        timestamp: new Date().toISOString(), threadId: Process.getCurrentThreadId(), threadName: null,
      };
      try { record.threadName = currentThreadName(); }
      catch (error) { fail(hitNumber, 'thread', error); }
      if (stack) {
        try {
          record.stack = readStack(context, stack, pc, method, definition);
        } catch (error) { fail(hitNumber, 'stack', error); }
      }
      if (capture !== undefined) {
        record.capture = Object.create(null);
        for (const [field, source] of entries) {
          try {
            record.capture[field] = typeof source === 'string' ? get(source) : source({ get });
          } catch (error) { fail(hitNumber, 'capture', error, field); }
        }
      }
    } catch (error) { failure ??= `framework: ${message(error)}`; }
    finally { active = false; if (record) records.push(record); }
  };
  const remove = attachSourceHook(pc, onHit);

  const snapshot = (error = failure) => ({
    location: { ...location },
    ...(error == null ? {} : { error }),
    data: records.map(record => ({ ...record,
      ...(record.capture === undefined ? {} : { capture: { ...record.capture } }),
      ...(record.stack === undefined ? {} : { stack: record.stack.map(frame => ({ ...frame })) }),
    })),
  });
  return {
    get status() { return removed ? 'removed' : 'registered'; },
    async current() {
      if (closed) return { data: [], error: 'Code watcher has stopped' };
      return snapshot();
    },
    async stop() {
      closed = true;
      try {
        await remove();
        removed = true;
        return snapshot();
      }
      catch (error) { return snapshot(message(error)); }
    },
  };
}

export const source = Object.freeze({ watch });
