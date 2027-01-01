import Java from 'frida-java-bridge';
import { runOnMainThread } from '../common/main-thread.js';
import { resolveView } from './target.js';

export const UI_STATES = ['exists', 'visible', 'hidden', 'focused', 'enabled'];

export async function checkUiState(target, state) {
  if (!UI_STATES.includes(state)) throw new TypeError(`Unknown UI state: ${state}`);
  return runOnMainThread(() => checkUiStateNow(resolveView(target), state));
}

// Keep the native visible rectangle for Style. Boolean checks only need to
// know whether any region remains, so they skip the full bounds projection.
export function visibilityNow(view) {
  const alpha = view.getAlpha();
  const result = { alpha };
  const View = Java.use('android.view.View');
  let effective = alpha;
  let parent = view.getParent();
  while (parent && View.class.isInstance(parent)) {
    const ancestor = Java.cast(parent, View);
    effective *= ancestor.getAlpha();
    parent = ancestor.getParent();
  }
  if (effective !== alpha) result.effectiveAlpha = effective;
  const none = visibilityReason => ({ ...result, visibilityReason });
  if (!view.isAttachedToWindow()) return none('detached');
  if (view.getVisibility() !== 0) return none('hidden');
  if (view.getWindowVisibility() !== 0) return none('windowHidden');
  if (!view.isShown()) return none('ancestorHidden');
  if (effective <= 0.01) return none('transparent');
  if (view.getWidth() <= 0 || view.getHeight() <= 0) return none('zeroSize');

  const Rect = Java.use('android.graphics.Rect');
  const region = Rect.$new();
  if (view.getClipBounds(region)) {
    // getGlobalVisibleRect starts with the full View. Start with its own clip
    // instead and let Android apply transforms, scrolling and ancestor clips.
    if (region.isEmpty() || !region.intersect(0, 0, view.getWidth(), view.getHeight())) return none('clipped');
    const parent = view.getParent();
    if (parent && !parent.getChildVisibleRect(view, region, null)) return none('clipped');
  } else if (!view.getGlobalVisibleRect(region)) {
    return none('clipped');
  }
  const origin = Java.array('int', [0, 0]);
  view.getRootView().getLocationOnScreen(origin);
  region.offset(origin[0], origin[1]);
  const frame = Rect.$new();
  view.getWindowVisibleDisplayFrame(frame);
  const withinFrame = frame.contains(region);
  if (!region.intersect(frame)) return none('outsideWindow');
  if (!withinFrame) result.visibilityReason = 'outsideWindow';
  result.region = { x: region.left.value, y: region.top.value, width: region.width(), height: region.height() };
  return result;
}

export function checkUiStateNow(view, state) {
  if (view === null) return false;
  switch (state) {
    case 'exists': return true;
    case 'visible': return Boolean(visibilityNow(view).region);
    case 'hidden': return !visibilityNow(view).region;
    case 'focused': return Boolean(view.isFocused());
    case 'enabled': return Boolean(view.isEnabled());
    default: throw new Error(`Unknown UI state: ${state}`);
  }
}
