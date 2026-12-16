import { codeBreakpoint, installDebugger } from '../common/debugger.js';
import { safeEmit } from '../common/reporting.js';

export async function source(definition, overrides, earlyReturn) {
  const values = codeOverrides(overrides, earlyReturn);
  if (earlyReturn !== undefined && (typeof earlyReturn !== 'string' || !earlyReturn.trim())) {
    throw new TypeError('earlyReturn must be a non-empty native expression; use (id)nil instead of null');
  }
  if (!definition || 'target' in definition) throw new TypeError('source requires a source location or address');
  const breakpoint = codeBreakpoint(definition);
  const stop = await installDebugger({
    breakpoint, overrides: values,
    ...(earlyReturn === undefined ? {} : { earlyReturn }),
  });
  let reported = false;
  return async () => {
    const result = await stop();
    if (reported) return;
    reported = true;
    safeEmit('override.source', { location: breakpoint, ...result });
  };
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
