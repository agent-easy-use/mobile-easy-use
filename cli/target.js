export function parseTarget(raw, action, allowPoint = false) {
  if (raw?.length !== 1) throw new Error('Provide exactly one --target');
  const value = raw[0];
  const target = ['[', '{', '"'].includes(value.trimStart()[0]) ? JSON.parse(value) : value;
  if (typeof target === 'string' && target.length) return target;
  if (Array.isArray(target) && target.length && target.every(step => typeof step === 'string' && step.length)) return target;
  if (allowPoint && target && Object.keys(target).length === 2 &&
      [target.x, target.y].every(n => Number.isFinite(n) && n >= 0)) return target;
  throw new Error('Invalid --target for ' + action);
}
