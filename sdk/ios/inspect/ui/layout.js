import { runOnMainThread } from '../../common/main-thread.js';
import { rectValue } from '../../common/geometry.js';
import { requireView } from '../../element/target.js';

export function rect(rectangle) {
  const value = rectValue(rectangle);
  if (!value) throw new Error('Invalid UIKit rectangle');
  return value;
}
export function pixels(rectangle, scale) {
  return Object.fromEntries(Object.entries(rectangle).map(([key, value]) => [key, value * scale]));
}
export function windowFor(view) {
  const window = view.window();
  if (window === null) throw new Error('UIView is not attached to a window');
  return window;
}
export function scaleFor(view) {
  const scale = Number(windowFor(view).screen().scale());
  if (!(scale > 0)) throw new Error('UIView screen scale is unavailable');
  return scale;
}

function edges(insets, scale) {
  const [top, left, bottom, right] = insets;
  return pixels({ top, left, bottom, right }, scale);
}

// Only constant size constraints installed on the target have a standalone
// dimension. Relative constraints depend on other items in the layout.
function sizeConstraints(view, scale) {
  const constraints = view.constraints(), sizes = [];
  for (let i = 0; i < Number(constraints.count()); i++) {
    const item = constraints.objectAtIndex_(i);
    if (!item.firstItem()?.handle.equals(view.handle) || item.secondItem() !== null) continue;
    const attribute = Number(item.firstAttribute());
    if (attribute !== 7 && attribute !== 8) continue;
    sizes.push({ dimension: attribute === 7 ? 'width' : 'height',
      relation: ['<=', '=', '>='][Number(item.relation()) + 1],
      constant: Number(item.constant()) * scale, priority: Number(item.priority()) });
  }
  return sizes;
}

export async function layout(target) {
  return runOnMainThread(() => {
    const view = requireView(target), scale = scaleFor(view);
    const bounds = pixels(rect(view.bounds()), scale);
    const result = {
      className: view.$className, unit: 'px', scale, width: bounds.width, height: bounds.height,
      layoutMargins: edges(view.layoutMargins(), scale),
    };
    const safeArea = edges(view.safeAreaInsets(), scale);
    if (Object.values(safeArea).some(Boolean)) result.safeAreaInsets = safeArea;
    const sizes = sizeConstraints(view, scale);
    if (sizes.length) result.sizeConstraints = sizes;
    const [width, height] = view.intrinsicContentSize();
    const intrinsic = {};
    if (width >= 0 && width * scale !== bounds.width) intrinsic.width = width * scale;
    if (height >= 0 && height * scale !== bounds.height) intrinsic.height = height * scale;
    if (Object.keys(intrinsic).length) result.intrinsicContentSize = intrinsic;
    return result;
  });
}
