import { resolveSource } from '../common/debugger/source.js';
import Java from 'frida-java-bridge';
import { backend, check, hitFactory, takeString, readVariable } from '../common/debugger/native.js';
import { registerBreakpoint } from '../common/debugger/index.js';

const MAX_RECORDS = 10000;

/**
 * Capture a Java frame at a source line. get() returns owned Frida values;
 * capture fields are kept as-is, without serialization or explicit disposal.
 * Only get itself expires after the callback. Saved wrappers follow Frida GC.
 */
async function watch(definition, options = {}) {
  const { line, condition } = definition;
  if (condition !== undefined && (typeof condition !== 'function' || Object.prototype.toString.call(condition) !== '[object Function]')) {
    throw new TypeError('Expected a synchronous condition callback');
  }
  const { capture, stack = 0 } = options;
  if (!Number.isInteger(stack) || stack < 0 || stack > 0x7fffffff) throw new TypeError('stack must be a non-negative 32-bit integer');
  const source = await resolveSource(definition);
  const entries = Object.entries(capture ?? {});
  let api, factory, breakpoint, closed = false, sequence = 0, failure = null;
  let removed = false;
  const records = [];
  const message = error => String(error?.message ?? error);
  const fail = (hitNumber, stage, error, field) => {
    const text = message(error);
    failure ??= `${stage}${field === undefined ? '' : ` ${field}`}, hit h${hitNumber}: ${text}`;
  };
  const onHit = hit => {
    if (closed) return;
    let active = true, record;
    const get = name => {
      if (!active) throw new Error('get is only valid during this source hit');
      factory ??= hitFactory(api, hit);
      return readVariable(api, hit, name, factory);
    };
    try {
      if (condition) {
        try {
          const matched = condition({ get });
          if (typeof matched !== 'boolean') throw new TypeError('Condition must return boolean');
          if (!matched) return;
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
      try { record.threadName = takeString(api, api.thread(hit)); }
      catch (error) { fail(hitNumber, 'thread', error); }
      if (stack) {
        try {
          const output = Memory.alloc(Process.pointerSize);
          check(api.stack(hit, stack, output), 'Read stack');
          record.stack = JSON.parse(takeString(api, output.readPointer())).map(
            ({ sourceFile, line, ...frame }) => ({ ...frame, fileName: sourceFile, lineNumber: line }),
          );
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
  const onFinish = (hit, error) => {
    // Pure observation has no post-capture writes/earlyReturn. Only native
    // failures before onHit (e.g. PushLocalFrame) need reporting here.
    if (!error) return;
    try { check(error, 'Complete source hit'); }
    catch (cause) { failure ??= `framework: ${message(cause)}`; }
  };

  const snapshot = (error = failure) => ({
    ...(error == null ? {} : { error }),
    data: records.map(record => ({ ...record,
      ...(record.capture === undefined ? {} : { capture: { ...record.capture } }),
      ...(record.stack === undefined ? {} : { stack: record.stack.map(frame => ({ ...frame })) }),
    })),
  });
  Java.performNow(() => {
    api = backend();
    breakpoint = registerBreakpoint(source, line, { onHit, onFinish });
  });
  const result = () => {
    const { location, error } = breakpoint.getLocationResult();
    if (error) return snapshot(error);
    return { ...snapshot(), location };
  };
  return {
    get status() { return removed ? 'removed' : 'registered'; },
    async current() {
      if (closed) return { data: [], error: 'Code watcher has stopped' };
      return result();
    },
    async stop() {
      closed = true;
      try {
        await breakpoint.remove();
        removed = true;
        return result();
      }
      catch (error) { return snapshot(message(error)); }
    },
  };
}

export const source = Object.freeze({ watch });
