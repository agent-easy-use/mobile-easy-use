import { resolveSource } from '../common/debugger/source.js';
import Java from 'frida-java-bridge';
import { registerBreakpoint } from '../common/debugger/index.js';
import { errorMessage, safeEmit } from '../common/reporting.js';
import { backend, check, hitFactory, takeString, readVariable, trackWrappers, writeVariable, encode } from '../common/debugger/native.js';

const addError = (record, stage, error, name) => {
  (record.errors ??= []).push({ stage, ...(name === undefined ? {} : { name }), message: errorMessage(error) });
};

// Override owns condition evaluation, writes, early return and diagnostic records.
// onFinish records the native completion result after ForceEarlyReturn has run.
export async function source(definition, overrides, earlyReturn) {
  const values = codeOverrides(overrides, earlyReturn);
  if (definition.condition !== undefined && typeof definition.condition !== 'function') {
    throw new Error('condition must be a function');
  }
  for (const fn of [definition.condition, ...Object.values(values), earlyReturn]) {
    if (typeof fn === 'function') requireSynchronous(fn);
  }
  const source = await resolveSource(definition);
  let removeOverride;
  Java.performNow(() => {
    const api = backend();
    let factory, returnType;
    let hitSequence = 0;

    // pendingHits: native Hit* address → JS hit state, connecting onHit to the later onFinish.
    // completedHits: records after native completion; concurrent hits may finish in a different order.
    const pendingHits = new Map();
    const completedHits = [];
    const makeHit = () => ({
      hitId: `h${++hitSequence}`,
      timestamp: new Date().toISOString(),
      thread: { id: String(Process.getCurrentThreadId()), name: null },
    });
    // get belongs to this hit and expires before its native frame is released.
    const onHit = hit => {
      const state = { record: makeHit(), order: hitSequence, returning: false, shouldRecord: true };
      pendingHits.set(hit.toString(), state);
      const { record } = state;
      const wrappers = [];
      let active = true;
      const get = name => {
        if (!active) throw new Error('get is only valid during this breakpoint hit');
        const value = readVariable(api, hit, name, factory);
        trackWrappers(value, wrappers);
        return value;
      };
      try {
        factory ??= hitFactory(api, hit);
        record.thread.name = takeString(api, api.thread(hit));
        const condition = definition.condition;
        if (condition !== undefined) {
          try {
            const matched = condition({ get });
            if (typeof matched !== 'boolean') throw new Error('Condition must return boolean');
            if (!matched) { state.shouldRecord = false; return; }
          } catch (error) { addError(record, 'condition', error); return; }
        }
        for (const [name, source] of Object.entries(values)) {
          try {
            const value = typeof source === 'function' ? source({ get }) : source;
            writeVariable(api, hit, name, value, factory);
          } catch (error) { addError(record, 'overrides', error, name); }
        }
        if (earlyReturn !== undefined) {
          try {
            const source = earlyReturn;
            const value = typeof source === 'function' ? source({ get }) : source;
            returnType ??= api.hitReturnType(hit).readUtf8String();
            const buffer = encode(value, returnType, factory);
            check(api.return(hit, buffer), 'Prepare earlyReturn');
            state.returning = true;
          } catch (error) { addError(record, 'earlyReturn', error); }
        }
      } catch (error) {
        api.cancelReturn(hit);
        state.returning = false;
        addError(record, 'framework', error);
      } finally {
        active = false;
        for (const wrapper of wrappers) {
          try { wrapper.$dispose(); } catch (_) { /* Keep releasing the remaining wrappers. */ }
        }
      }
    };
    // Only native completion can tell us whether ForceEarlyReturn actually succeeded.
    const onFinish = (hit, error) => {
      const key = hit.toString();
      const state = pendingHits.get(key) ?? { record: makeHit(), order: hitSequence, shouldRecord: true };
      pendingHits.delete(key);
      if (error !== 0) {
        try { check(error, 'Complete breakpoint'); }
        catch (cause) { addError(state.record, state.returning ? 'earlyReturn' : 'framework', cause); }
      }
      if (state.shouldRecord) completedHits.push(state);
    };

    const breakpoint = registerBreakpoint(source, definition.line, { onHit, onFinish });
    let removing;
    removeOverride = () => {
      if (!removing) removing = breakpoint.remove().then(() => {
        const { location, error } = breakpoint.getLocationResult();
        safeEmit('override.source', {
          location: { file: definition.file, line: definition.line, ...location },
          ...(error && { error }),
          records: completedHits.sort((a, b) => a.order - b.order).map(hitState => hitState.record),
        });
      }).catch(error => { removing = undefined; throw error; });
      return removing;
    };
  });
  return removeOverride;
}

// The public types define the configuration shape; reject functions that cannot run synchronously.
function requireSynchronous(fn) {
  const kind = Object.prototype.toString.call(fn);
  if (['[object AsyncFunction]', '[object GeneratorFunction]', '[object AsyncGeneratorFunction]'].includes(kind)) {
    throw new Error('Debugger callbacks must be synchronous, not async or generators');
  }
}

function codeOverrides(values, earlyReturn) {
  if (values !== undefined && (!values || typeof values !== 'object' || Array.isArray(values))) {
    throw new TypeError('overrides must be a variable mapping');
  }
  const copy = { ...values };
  if (!Object.keys(copy).length && earlyReturn === undefined) {
    throw new Error('Provide overrides or earlyReturn');
  }
  return copy;
}
