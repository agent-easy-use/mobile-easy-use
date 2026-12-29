import ObjC from 'frida-objc-bridge';
import { corners, visibleBounds } from '../../../common/visible-bounds.js';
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

function clippedBounds(view, bounds, scale) {
  const clips = [];
  const window = windowFor(view);
  for (let parent = view.superview(); parent; parent = parent.superview()) {
    if (!parent.clipsToBounds() && !parent.handle.equals(window.handle)) continue;
    const points = corners(rect(parent.bounds())).map(point => {
      const [x, y] = view.convertPoint_fromView_(point, parent);
      return [x * scale, y * scale];
    });
    clips.push(points);
  }
  return visibleBounds(bounds, clips);
}

function scrollInfo(view, scale, bounds) {
  const [x, y] = view.contentOffset(), [width, height] = view.contentSize();
  const insets = view.adjustedContentInset();
  const [top, left, bottom, right] = insets;
  const enabled = Boolean(view.isScrollEnabled());
  const result = {
    offset: pixels({ x, y }, scale), contentSize: pixels({ width, height }, scale),
    viewportSize: { width: bounds.width, height: bounds.height }, scrollEnabled: enabled,
    canScroll: {
      left: enabled && x > -left, up: enabled && y > -top,
      right: enabled && x + bounds.width / scale < width + right,
      down: enabled && y + bounds.height / scale < height + bottom,
    },
  };
  const content = edges(view.contentInset(), scale);
  if (Object.values(content).some(Boolean)) result.contentInset = content;
  const adjusted = edges(insets, scale);
  if (Object.values(adjusted).some(Boolean)) result.adjustedContentInset = adjusted;
  return result;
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
      layoutMargins: edges(view.layoutMargins(), scale), safeAreaInsets: edges(view.safeAreaInsets(), scale),
      layoutDirection: Number(view.effectiveUserInterfaceLayoutDirection()) === 1 ? 'rtl' : 'ltr',
      translatesAutoresizingMaskIntoConstraints: Boolean(view.translatesAutoresizingMaskIntoConstraints()),
      clipping: { clipsToBounds: Boolean(view.clipsToBounds()) },
    };
    const [a, b, c, d, tx, ty] = view.transform();
    if (a !== 1 || b || c || d !== 1 || tx || ty)
      result.transform = { a, b, c, d, tx: tx * scale, ty: ty * scale };
    const visible = a * d === b * c ? { unavailable: true } : clippedBounds(view, bounds, scale);
    if (visible) result.visibleBounds = visible;
    const sizes = sizeConstraints(view, scale);
    if (sizes.length) result.sizeConstraints = sizes;
    const [width, height] = view.intrinsicContentSize();
    if (width >= 0 || height >= 0) {
      const size = {};
      if (width >= 0) size.width = width * scale;
      if (height >= 0) size.height = height * scale;
      result.intrinsicContentSize = size;
      result.contentHuggingPriority = { horizontal: Number(view.contentHuggingPriorityForAxis_(0)),
        vertical: Number(view.contentHuggingPriorityForAxis_(1)) };
      result.compressionResistancePriority = {
        horizontal: Number(view.contentCompressionResistancePriorityForAxis_(0)),
        vertical: Number(view.contentCompressionResistancePriorityForAxis_(1)),
      };
    }
    if (view.isKindOfClass_(ObjC.classes.UIStackView)) {
      result.axis = Number(view.axis()) ? 'vertical' : 'horizontal';
      result.alignment = Number(view.alignment());
      result.distribution = Number(view.distribution());
      if (Number(view.spacing())) result.spacing = Number(view.spacing()) * scale;
    }
    if (view.isKindOfClass_(ObjC.classes.UIControl)) {
      result.contentHorizontalAlignment = Number(view.contentHorizontalAlignment());
      result.contentVerticalAlignment = Number(view.contentVerticalAlignment());
    }
    if (view.isKindOfClass_(ObjC.classes.UITextView))
      result.textContainerInset = edges(view.textContainerInset(), scale);
    if (view.isKindOfClass_(ObjC.classes.UIScrollView)) result.scroll = scrollInfo(view, scale, bounds);
    return result;
  });
}
