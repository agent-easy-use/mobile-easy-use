import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { registerView, sweep } from '../../element/meu-id.js';
import { requireView } from '../../element/target.js';
import { localBounds } from './layout.js';

export async function tree(target, depth = 3) {
  if (!Number.isInteger(depth) || depth < 0 || depth > 64) {
    throw new TypeError('tree depth must be an integer from 0 to 64');
  }
  return runOnMainThread(() => {
    sweep();
    const Group = Java.use('android.view.ViewGroup');
    function visit(view, level) {
      const wrapper = Java.cast(view, Java.use(view.$className));
      const node = { className: wrapper.$className, meuId: registerView(view), target: wrapper, bounds: localBounds(wrapper), children: [] };
      if (level < depth && Group.class.isInstance(view)) {
        const group = Java.cast(view, Group);
        for (let i = 0; i < group.getChildCount(); i++) node.children.push(visit(group.getChildAt(i), level + 1));
      }
      return node;
    }
    return visit(requireView(target), 0);
  });
}
