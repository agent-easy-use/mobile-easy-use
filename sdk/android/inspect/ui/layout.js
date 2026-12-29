import { corners, visibleBounds } from '../../../common/visible-bounds.js';
import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';

export function localBounds(view) {
  return { x: 0, y: 0, width: Number(view.getWidth()), height: Number(view.getHeight()) };
}

function info(view) {
  const density = Number(view.getResources().getDisplayMetrics().density.value);
  if (!(density > 0)) throw new Error('View density is unavailable');
  return { unit: 'px', density };
}

function mapped(view, matrix) {
  const rect = Java.use('android.graphics.RectF').$new(0, 0, view.getWidth(), view.getHeight());
  matrix.mapRect(rect);
  const x = Number(rect.left.value), y = Number(rect.top.value);
  return { x, y, width: Number(rect.right.value) - x, height: Number(rect.bottom.value) - y };
}

// Global matrices use the same root coordinate frame. Converting with the inverse
// destination matrix preserves rotations/scales rather than transforming an AABB twice.
function globalMatrix(view) {
  const matrix = Java.use('android.graphics.Matrix').$new();
  view.transformMatrixToGlobal(matrix);
  return matrix;
}

export function projectInto(destination) {
  const inverse = Java.use('android.graphics.Matrix').$new();
  if (!globalMatrix(destination).invert(inverse)) throw new Error('Destination transform is not invertible');
  const matrix = Java.use('android.graphics.Matrix').$new();
  return view => {
    matrix.setConcat(inverse, globalMatrix(view));
    return mapped(view, matrix);
  };
}

export function boundsInView(view, destination) {
  return projectInto(destination)(view);
}

export function projectToScreen(root) {
  const origin = Java.array('float', [0, 0]);
  globalMatrix(root).mapPoints(origin);
  const location = Java.array('int', [0, 0]);
  root.getLocationOnScreen(location);
  const dx = Number(location[0]) - Number(origin[0]), dy = Number(location[1]) - Number(origin[1]);
  return view => {
    const matrix = globalMatrix(view);
    matrix.postTranslate(dx, dy);
    return mapped(view, matrix);
  };
}

export function windowGeometry(view) {
  if (!view.isAttachedToWindow()) throw new Error('View is not attached to a window');
  const root = view.getRootView();
  return { root, bounds: localBounds(root), targetBounds: boundsInView(view, root) };
}

function as(value, name) {
  if (!value) return null;
  const type = Java.use(name);
  return type.class.isInstance(value) ? Java.cast(value, type) : null;
}

function padding(view) {
  return { left: view.getPaddingLeft(), top: view.getPaddingTop(),
    right: view.getPaddingRight(), bottom: view.getPaddingBottom() };
}

function clipRect(view) {
  const rect = view.getClipBounds();
  return rect && { x: rect.left.value, y: rect.top.value, width: rect.width(), height: rect.height() };
}

function clippedBounds(view, bounds) {
  if (!view.isAttachedToWindow()) return { unavailable: true };
  const inverse = Java.use('android.graphics.Matrix').$new();
  if (!globalMatrix(view).invert(inverse)) return { unavailable: true };
  const matrix = Java.use('android.graphics.Matrix').$new();
  const clips = [];
  const own = clipRect(view);
  if (own) clips.push(corners(own));
  const root = view.getRootView();
  let parent = as(view.getParent(), 'android.view.ViewGroup');
  while (parent) {
    matrix.setConcat(inverse, globalMatrix(parent));
    const outer = localBounds(parent);
    const clip = clipRect(parent);
    const regions = clip ? [clip] : [];
    if (parent.getClipChildren() || parent.equals(root)) regions.push(outer);
    if (parent.getClipToPadding()) {
      const p = padding(parent);
      if (p.left || p.top || p.right || p.bottom) regions.push({
        x: p.left, y: p.top, width: Math.max(0, outer.width - p.left - p.right),
        height: Math.max(0, outer.height - p.top - p.bottom),
      });
    }
    for (const region of regions) {
      const points = Java.array('float', corners(region).flat());
      matrix.mapPoints(points);
      clips.push([0, 2, 4, 6].map(i => [Number(points[i]), Number(points[i + 1])]));
    }
    parent = as(parent.getParent(), 'android.view.ViewGroup');
  }
  return visibleBounds(bounds, clips);
}

function dimension(n) {
  return n === -1 ? 'match_parent' : n === -2 ? 'wrap_content' : n;
}

function layoutParams(params) {
  const result = { className: params.$className, width: dimension(params.width.value),
    height: dimension(params.height.value) };
  const linear = as(params, 'android.widget.LinearLayout$LayoutParams');
  const aligned = linear ?? as(params, 'android.widget.FrameLayout$LayoutParams');
  if (aligned && aligned.gravity.value !== -1) result.gravity = aligned.gravity.value;
  if (linear && linear.weight.value) result.weight = linear.weight.value;
  return result;
}

function transform(view) {
  const result = {};
  const tx = view.getTranslationX(), ty = view.getTranslationY(), tz = view.getTranslationZ();
  const sx = view.getScaleX(), sy = view.getScaleY();
  const rotation = view.getRotation(), rx = view.getRotationX(), ry = view.getRotationY();
  if (tx) result.translationX = tx;
  if (ty) result.translationY = ty;
  if (tz) result.translationZ = tz;
  if (sx !== 1) result.scaleX = sx;
  if (sy !== 1) result.scaleY = sy;
  if (rotation) result.rotation = rotation;
  if (rx) result.rotationX = rx;
  if (ry) result.rotationY = ry;
  if (sx !== 1 || sy !== 1 || rotation || rx || ry) {
    result.pivotX = view.getPivotX();
    result.pivotY = view.getPivotY();
  }
  return result;
}

function scrollInfo(view, p, text) {
  const container = as(view, 'android.widget.ScrollView') ?? as(view, 'android.widget.HorizontalScrollView');
  const x = view.getScrollX(), y = view.getScrollY();
  // A static TextView can report overflow via canScrollVertically even
  // when it has no movement method to scroll its text.
  if (text && !text.getMovementMethod() && !x && !y && !view.isScrollContainer()) return null;
  const canScroll = { left: view.canScrollHorizontally(-1), right: view.canScrollHorizontally(1),
    up: view.canScrollVertically(-1), down: view.canScrollVertically(1) };
  if (!container && !x && !y && !Object.values(canScroll).some(Boolean) &&
      !view.isScrollContainer() && !as(view, 'android.widget.AbsListView')) return null;
  const result = { canScroll, viewportSize: {
    width: Math.max(0, view.getWidth() - p.left - p.right),
    height: Math.max(0, view.getHeight() - p.top - p.bottom),
  } };
  // A virtualized list's View scroll offset is not its data set offset.
  if (container || x || y) result.offset = { x, y };
  const child = container?.getChildAt(0);
  if (child) result.contentSize = { width: child.getWidth(), height: child.getHeight() };
  return result;
}

export async function layout(target) {
  return runOnMainThread(() => {
    const view = requireView(target);
    const bounds = localBounds(view);
    const params = view.getLayoutParams();
    const margins = as(params, 'android.view.ViewGroup$MarginLayoutParams');
    const result = {
      className: view.$className, ...info(view), width: bounds.width, height: bounds.height,
      padding: padding(view),
      margin: margins ? { left: margins.leftMargin.value, top: margins.topMargin.value,
        right: margins.rightMargin.value, bottom: margins.bottomMargin.value }
        : { left: 0, top: 0, right: 0, bottom: 0 },
      layoutDirection: view.getLayoutDirection() === 1 ? 'rtl' : 'ltr',
    };
    if (params) result.layoutParams = layoutParams(params);
    if (view.getMeasuredWidth() !== bounds.width) result.measuredWidth = view.getMeasuredWidth();
    if (view.getMeasuredHeight() !== bounds.height) result.measuredHeight = view.getMeasuredHeight();
    const text = as(view, 'android.widget.TextView'), linear = as(view, 'android.widget.LinearLayout');
    const minWidth = Math.max(view.getMinimumWidth(), text?.getMinWidth() ?? 0);
    const minHeight = Math.max(view.getMinimumHeight(), text?.getMinHeight() ?? 0);
    if (minWidth) result.minWidth = minWidth;
    if (minHeight) result.minHeight = minHeight;
    if (text) {
      const w = text.getMaxWidth(), h = text.getMaxHeight();
      if (w >= 0 && w < 2147483647) result.maxWidth = w;
      if (h >= 0 && h < 2147483647) result.maxHeight = h;
      result.textAlignment = text.getTextAlignment();
    }
    if (linear || text) result.gravity = (linear ?? text).getGravity();
    if (linear) result.orientation = linear.getOrientation() ? 'vertical' : 'horizontal';
    const visible = clippedBounds(view, bounds);
    if (visible) result.visibleBounds = visible;
    const changes = transform(view);
    if (Object.keys(changes).length) result.transform = changes;
    const group = as(view, 'android.view.ViewGroup');
    const clipping = group ? { clipChildren: group.getClipChildren(), clipToPadding: group.getClipToPadding() } : {};
    const clip = clipRect(view);
    if (clip) clipping.clipBounds = clip;
    if (Object.keys(clipping).length) result.clipping = clipping;
    const scroll = scrollInfo(view, result.padding, text);
    if (scroll) result.scroll = scroll;
    return result;
  });
}
