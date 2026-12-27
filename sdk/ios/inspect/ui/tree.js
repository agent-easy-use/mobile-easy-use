import { runOnMainThread } from '../../common/main-thread.js';
import { registerView, sweep } from '../../element/meu-id.js';
import { requireView } from '../../element/target.js';
import { rect, pixels, scaleFor } from './layout.js';

export async function tree(target, depth = 3) {
  if (!Number.isInteger(depth) || depth < 0 || depth > 64) {
    throw new TypeError('tree depth must be an integer from 0 to 64');
  }
  return runOnMainThread(() => {
    sweep();
    const root = requireView(target);
    const scale = scaleFor(root);
    function visit(view, level) {
      const node = { className: view.$className, meuId: registerView(view), target: view, bounds: pixels(rect(view.bounds()), scale), children: [] };
      if (level < depth) {
        const children = view.subviews();
        for (let i = 0; i < Number(children.count()); i++) node.children.push(visit(children.objectAtIndex_(i), level + 1));
      }
      return node;
    }
    return visit(root, 0);
  });
}
