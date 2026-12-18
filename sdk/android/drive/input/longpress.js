import { performPress, resolveInputTarget } from './utils.js';

export async function inputLongPress(target) {
  const { x, y } = resolveInputTarget(target);
  await performPress(x, y, 600);
}
