import ObjC from 'frida-objc-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { resolveView } from '../../element/target.js';
import { rect, pixels, scaleFor } from './layout.js';

function nonEmptyString(value) {
  if (value === null || value === undefined || typeof value.toString !== 'function') return null;
  const text = value.toString();
  return text.length > 0 ? text : null;
}

export async function tree(target, depth = 3) {
  if (!Number.isInteger(depth) || depth < 0 || depth > 64) {
    throw new TypeError('tree depth must be an integer from 0 to 64');
  }
  return runOnMainThread(() => {
    const root = resolveView(target);
    if (root === null) throw new Error('UI target was not found');
    const scale = scaleFor(root);
    const UIControl = ObjC.classes.UIControl;
    const textSelector = ObjC.selector('text');
    const titleSelector = ObjC.selector('currentTitle');
    function visit(view, level) {
      const node = { className: view.$className, target: view, bounds: pixels(rect(view.bounds()), scale), children: [] };
      const identifier = nonEmptyString(view.accessibilityIdentifier());
      if (identifier !== null) node.identifier = identifier;
      const label = nonEmptyString(view.accessibilityLabel());
      if (label !== null) node.label = label;
      let text = null;
      if (view.respondsToSelector_(textSelector)) text = nonEmptyString(view.text());
      else if (view.respondsToSelector_(titleSelector)) text = nonEmptyString(view.currentTitle());
      if (text !== null) node.text = text;
      if (view.isKindOfClass_(UIControl) && Boolean(view.isUserInteractionEnabled())) node.clickable = true;
      if (level < depth) {
        const children = view.subviews();
        for (let i = 0; i < Number(children.count()); i++) node.children.push(visit(children.objectAtIndex_(i), level + 1));
      }
      return node;
    }
    return visit(root, 0);
  });
}
