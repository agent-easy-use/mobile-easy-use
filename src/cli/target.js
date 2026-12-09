import { validateTarget } from '../client/commands/target.js';

export function parseTarget(raw, action, allowPoint = false) {
  if (raw?.length !== 1) throw new Error('Provide exactly one --target');
  const value = raw[0];
  const target = ['[', '{', '"'].includes(value.trimStart()[0]) ? JSON.parse(value) : value;
  return validateTarget(target, action, allowPoint);
}
