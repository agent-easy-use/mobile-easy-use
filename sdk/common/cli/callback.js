import { getModuleFunction } from '../modules.js';

export function getCallback(reference, flag) {
  const fn = getModuleFunction(reference);
  if (Object.prototype.toString.call(fn) !== '[object Function]' || typeof fn !== 'function') {
    throw new Error('--' + flag + ' must be a synchronous function');
  }
  return fn;
}
