import ObjC from 'frida-objc-bridge';
import { rectValue } from '../common/geometry.js';
import { runOnMainThread } from '../common/main-thread.js';
import { resolveView } from './target.js';

export const UI_STATES = ['exists', 'visible', 'hidden', 'focused', 'enabled'];

export async function checkUiState(target, state) {
  if (!UI_STATES.includes(state)) throw new TypeError(`Unknown UI state: ${state}`);
  return runOnMainThread(() => checkUiStateNow(resolveView(target), state));
}

function intersect(left, right) {
  const leftEdge = Math.max(left.x, right.x);
  const topEdge = Math.max(left.y, right.y);
  return {
    x: leftEdge,
    y: topEdge,
    width: Math.min(left.x + left.width, right.x + right.width) - leftEdge,
    height: Math.min(left.y + left.height, right.y + right.height) - topEdge,
  };
}

const colorAlpha = new NativeFunction(Module.getGlobalExportByName('CGColorGetAlpha'), 'double', ['pointer']);

// A UIView mask and a directly assigned layer mask both appear on the backing layer.
// Only use the frame when the mask draws a simple filled rectangle.
function rectangularMask(view) {
  const mask = view.layer().mask();
  if (!mask || mask.$className !== 'CALayer' || mask.contents() || mask.sublayers() ||
      mask.cornerRadius() || mask.shadowOpacity() || mask.borderWidth() || mask.mask()) return null;
  const fill = mask.backgroundColor();
  if (!fill || fill.isNull() || !colorAlpha(fill)) return null;
  if (mask.isHidden() || !mask.opacity()) return [[0, 0], [0, 0]];
  const [, b, c] = mask.affineTransform();
  if (b || c) return null;
  return mask.frame();
}

function boundsOnScreen(view, window, rect = view.bounds()) {
  const bounds = view.convertRect_toView_(rect, window);
  return rectValue(window.convertRect_toWindow_(bounds, NULL));
}

// Regions stay in screen points until Style serializes them as pixels.
export function visibilityNow(view) {
  const window = view.window();
  const alpha = Number(view.alpha());
  const result = { alpha };
  let effective = 1;
  let hidden;
  const clips = [];
  for (let ancestor = view; ancestor; ancestor = ancestor.superview()) {
    if (!hidden && ancestor.isHidden()) {
      hidden = ancestor === view ? 'hidden'
        : window && ancestor.handle.equals(window.handle) ? 'windowHidden' : 'ancestorHidden';
    }
    effective *= ancestor === view ? alpha : Number(ancestor.alpha());
    if (ancestor !== view && ancestor.clipsToBounds()) {
      clips.push({ owner: ancestor, rect: ancestor.bounds(), reason: 'ancestorClipping' });
    }
    const mask = rectangularMask(ancestor);
    if (mask) clips.push({ owner: ancestor, rect: mask, reason: ancestor === view ? 'clipped' : 'ancestorClipping' });
  }
  if (effective !== alpha) result.effectiveAlpha = effective;
  const none = visibilityReason => ({ ...result, visibilityReason });
  if (!window) return none('detached');
  if (hidden) return none(hidden);
  if (effective <= 0.01) return none('transparent');
  const bounds = rectValue(view.bounds());
  if (bounds.width <= 0 || bounds.height <= 0) return none('zeroSize');

  let region = boundsOnScreen(view, window);
  function applyClip(rect, reason) {
    const next = intersect(region, rect);
    if (next.width <= 0 || next.height <= 0) return false;
    if (next.width < region.width - 1e-6 || next.height < region.height - 1e-6)
      result.visibilityReason ??= reason;
    region = next;
    return true;
  }
  if (!applyClip(boundsOnScreen(window, window), 'outsideWindow')) return none('outsideWindow');
  if (!applyClip(rectValue(window.screen().bounds()), 'outsideScreen')) return none('outsideScreen');
  for (const { owner, rect, reason } of clips) {
    const size = rectValue(rect);
    if (size.width <= 0 || size.height <= 0 ||
        !applyClip(boundsOnScreen(owner, window, rect), reason)) return none(reason);
  }
  result.region = region;
  return result;
}

export function checkUiStateNow(view, state) {
  if (view === null) return false;
  switch (state) {
    case 'exists': return true;
    case 'visible': return Boolean(visibilityNow(view).region);
    case 'hidden': return !visibilityNow(view).region;
    case 'focused': return Boolean(view.isFirstResponder());
    case 'enabled':
      if (!view.isUserInteractionEnabled()) return false;
      return !view.isKindOfClass_(ObjC.classes.UIControl) || Boolean(view.isEnabled());
    default: throw new Error(`Unknown UI state: ${state}`);
  }
}
