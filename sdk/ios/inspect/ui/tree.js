import ObjC from 'frida-objc-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { registerView, sweep } from '../../element/meu-id.js';
import { requireView } from '../../element/target.js';
import { rect, pixels, scaleFor, windowFor } from './layout.js';

function nonEmptyString(value) {
  if (value === null || value === undefined || typeof value.toString !== 'function') return null;
  const text = value.toString();
  return text.length > 0 ? text : null;
}

function readText(view, classes) {
  if (view.isKindOfClass_(classes.UILabel)) return nonEmptyString(view.text());
  if (view.isKindOfClass_(classes.UIButton)) return nonEmptyString(view.currentTitle());
  if (view.isKindOfClass_(classes.UITextField) || view.isKindOfClass_(classes.UITextView)) {
    return Boolean(view.isSecureTextEntry()) ? null : nonEmptyString(view.text());
  }
  return null;
}

function treeBounds(root, space) {
  const scale = scaleFor(root);
  const local = view => pixels(rect(view.bounds()), scale);
  const relative = (view, reference) => pixels(rect(view.convertRect_toView_(view.bounds(), reference)), scale);
  switch (space) {
    case 'local': return local;
    case 'target': return view => relative(view, root);
    case 'parent':
      return view => {
        const parent = view.superview();
        return parent ? relative(view, parent) : local(view);
      };
    case 'window': {
      const window = windowFor(root);
      return view => relative(view, window);
    }
    case 'screen': {
      const screen = windowFor(root).screen().coordinateSpace();
      return view => pixels(rect(view.convertRect_toCoordinateSpace_(view.bounds(), screen)), scale);
    }
    default: throw new TypeError('Invalid tree space');
  }
}

export async function tree(target, depth = 3, space) {
  if (!Number.isInteger(depth) || depth < 0 || depth > 64) {
    throw new TypeError('tree depth must be an integer from 0 to 64');
  }
  return runOnMainThread(() => {
    sweep();
    const root = requireView(target);
    const bounds = space === undefined ? null : treeBounds(root, space);
    const textClasses = {
      UILabel: ObjC.classes.UILabel,
      UIButton: ObjC.classes.UIButton,
      UITextField: ObjC.classes.UITextField,
      UITextView: ObjC.classes.UITextView,
    };
    function visit(view, level) {
      const node = { className: view.$className, meuId: registerView(view), target: view, children: [] };
      if (bounds) node.bounds = bounds(view);
      const identifier = nonEmptyString(view.accessibilityIdentifier());
      if (identifier !== null) node.identifier = identifier;
      const accessibilityLabel = nonEmptyString(view.accessibilityLabel());
      if (accessibilityLabel !== null) node.accessibilityLabel = accessibilityLabel;
      const text = readText(view, textClasses);
      if (text !== null) node.text = text;
      if (level < depth) {
        const children = view.subviews();
        for (let i = 0; i < Number(children.count()); i++) node.children.push(visit(children.objectAtIndex_(i), level + 1));
      }
      return node;
    }
    return visit(root, 0);
  });
}
