import { performPress, resolveInputTarget } from './utils.js';

export async function inputClick(target) {
  const { x, y } = resolveInputTarget(target);
  await performPress(x, y, 16);
}
