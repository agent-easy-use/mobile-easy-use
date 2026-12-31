import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';
import { scaleFor } from './layout.js';

export async function style(target) {
  return runOnMainThread(() => {
    const view = requireView(target);
    const scale = scaleFor(view);
    const result = {
      className: view.$className, unit: 'px', scale,
      clipping: { clipsToBounds: Boolean(view.clipsToBounds()) },
    };
    const [a, b, c, d, tx, ty] = view.transform();
    if (a !== 1 || b || c || d !== 1 || tx || ty) {
      result.transform = { a, b, c, d, tx: tx * scale, ty: ty * scale };
    }
    return result;
  });
}
