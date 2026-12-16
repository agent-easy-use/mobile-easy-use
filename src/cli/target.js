import { validateTarget } from '../client/commands/target.js';

export function parseTarget(raw, action, allowPoint = false) {
  if (raw?.length !== 1) throw new Error('Provide exactly one --target');
  const value = raw[0];
  const target = ['[', '{', '"'].includes(value.trimStart()[0]) ? JSON.parse(value) : value;
  if (action === 'wait' && target && typeof target === 'object' && !Array.isArray(target)) {
    throw new Error('wait requires a control identifier or path. See meu help target.');
  }
  return validateTarget(target, action, allowPoint);
}
