import { driveError } from '../error.js';
import ObjC from 'frida-objc-bridge';
import { rectValue } from '../../common/geometry.js';
import { intersectBounds, requirePoint, scrollCoordinates, validBounds } from './input-geometry.js';
import { resolveView } from '../../element/target.js';

export function requireActiveApp() {
  const state = Number(ObjC.classes.UIApplication.sharedApplication().applicationState());
  if (state === 1) {
    throw driveError('TARGET_INACTIVE', 'The app is inactive. Retry when the app is active.');
  }
  if (state !== 0) throw driveError('TARGET_NOT_FOREGROUND', 'The app is not in the foreground.');
}

function rectOnScreen(view, space) {
  return rectValue(view.convertRect_toCoordinateSpace_(view.bounds(), space));
}

function activeWindow() {
  const app = ObjC.classes.UIApplication.sharedApplication();
  const scenes = app.connectedScenes().allObjects();
  const candidates = [];
  for (let i = 0; i < Number(scenes.count()); i += 1) {
    const scene = scenes.objectAtIndex_(i);
    if (Number(scene.activationState()) !== 0 || typeof scene.windows !== 'function') continue;
    const windows = scene.windows();
    for (let j = 0; j < Number(windows.count()); j += 1) {
      const window = windows.objectAtIndex_(j);
      if (Boolean(window.isKeyWindow())) candidates.push(window);
    }
  }
  if (candidates.length !== 1) {
    throw driveError('INVALID_TARGET', 'input requires one foreground key window');
  }
  return candidates[0];
}

// Called on the target App's main queue immediately before dispatch. No AX/XCTest query.
function inputContext(view = null) {
  const window = view ? view.window() : activeWindow();
  const scene = window?.windowScene();
  if (!scene || Number(scene.activationState()) !== 0) {
    throw driveError('VIEW_NOT_VISIBLE', 'target requires a foreground UIWindowScene');
  }
  const screen = window.screen();
  if (!screen.isEqual_(ObjC.classes.UIScreen.mainScreen())) {
    throw driveError('INVALID_TARGET', 'external-display input is not supported');
  }
  const space = screen.coordinateSpace();
  const screenBounds = rectValue(space.bounds());
  const appBounds = intersectBounds(rectOnScreen(window, space), screenBounds);
  const orientation = Number(scene.interfaceOrientation());
  if (!validBounds(appBounds) || ![1, 2, 3, 4].includes(orientation)) {
    throw driveError('VIEW_NOT_VISIBLE', 'window geometry is unavailable');
  }
  return { window, space, bounds: appBounds, orientation };
}

function viewInputTarget(view) {
  const { space, bounds: area, orientation } = inputContext(view);
  let bounds = intersectBounds(rectOnScreen(view, space), area);
  for (let ancestor = view; ancestor; ancestor = ancestor.superview()) {
    if (Boolean(ancestor.isHidden()) || Number(ancestor.alpha()) <= 0.01
        || !Boolean(ancestor.isUserInteractionEnabled())) {
      throw driveError('VIEW_NOT_VISIBLE', 'UIView or an ancestor cannot receive touches');
    }
    if (Boolean(ancestor.clipsToBounds())) {
      bounds = intersectBounds(bounds, rectOnScreen(ancestor, space));
    }
  }
  if (!bounds) throw driveError('VIEW_NOT_VISIBLE', 'UIView has no visible input area');
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  return { point: { x, y }, bounds, orientation };
}

function describeView(view) {
  const name = view.$className;
  // Diagnostics must not replace the original input error if a custom getter fails.
  try {
    const identifier = view.accessibilityIdentifier();
    return identifier ? `${name}(identifier=${JSON.stringify(String(identifier))})` : name;
  } catch (_) {
    return name;
  }
}

function requireScreenHit(view, point, targetWindow = view.window()) {
  const scene = targetWindow.windowScene();
  const space = targetWindow.screen().coordinateSpace();
  // UIApplication.windows documents back-to-front order, including equal-level windows.
  // Do not sort by level or substitute scene.windows/keyWindow: neither establishes that order.
  const windows = ObjC.classes.UIApplication.sharedApplication().windows();
  if (!Boolean(windows.containsObject_(targetWindow))) {
    throw driveError('INVALID_TARGET', 'target window is absent from the ordered App windows');
  }
  for (let i = Number(windows.count()) - 1; i >= 0; i -= 1) {
    const window = windows.objectAtIndex_(i);
    if (!window.windowScene()?.isEqual_(scene) || Boolean(window.isHidden())
        || Number(window.alpha()) <= 0.01 || !Boolean(window.isUserInteractionEnabled())) continue;
    const local = window.convertPoint_fromCoordinateSpace_([point.x, point.y], space);
    const hit = window.hitTest_withEvent_(local, null);
    if (!hit) continue;
    if (hit.isEqual_(view) || hit.isDescendantOfView_(view)) return hit;
    const location = window.isEqual_(targetWindow) ? 'the target window' : 'another App window';
    throw driveError('TOUCH_TARGET_MISMATCH', `target ${describeView(view)} does not receive the touch at screen point (${point.x}, ${point.y}); hit ${describeView(hit)} in ${location}`);
  }
  throw driveError('NO_TOUCH_RECEIVER', `no view receives the touch at screen point (${point.x}, ${point.y}) for target ${describeView(view)} in its App scene`);
}

// Runs entirely in one App main-queue turn: lookup, visibility and screen geometry.
function prepareInputCommand(action, target, parameters = {}) {
  requireActiveApp();
  const { text, duration, direction, distance } = parameters;
  if (action === 'input' && typeof text !== 'string') {
    throw driveError('INVALID_ARGUMENT', 'text must be a string');
  }
  if (action === 'longPress' && (!Number.isFinite(duration) || duration <= 0)) {
    throw driveError('INVALID_ARGUMENT', 'duration must be a positive finite number');
  }
  if (action === 'scroll' && (!Number.isFinite(distance) || distance <= 0
      || !['up', 'down', 'left', 'right'].includes(direction))) {
    throw driveError('INVALID_ARGUMENT', 'scroll requires a valid direction and positive finite distance');
  }

  let resolved;
  let view;
  if (target && typeof target === 'object' && !target.handle
      && Number.isFinite(target.x) && Number.isFinite(target.y)) {
    const { bounds, orientation } = inputContext();
    resolved = { point: requirePoint({ x: target.x, y: target.y }, bounds), bounds, orientation };
  } else {
    try {
      view = resolveView(target);
    } catch (error) {
      if (error instanceof TypeError) throw driveError('INVALID_TARGET', `${error.message}`);
      throw error;
    }
    if (view === null) throw driveError('ELEMENT_NOT_FOUND', 'UI target did not match a UIView');
    resolved = viewInputTarget(view);
  }

  const { point, bounds, orientation } = resolved;
  const command = { action, point, orientation };
  if (action === 'scroll') command.gesture = scrollCoordinates(bounds, point, direction, distance);
  if (action === 'input') command.text = text;
  if (action === 'longPress') command.duration = duration;
  let hit;
  if (view) hit = requireScreenHit(view, command.gesture
    ? { x: command.gesture.startX, y: command.gesture.startY } : command.point);
  if (action === 'input' && !view) {
    const window = activeWindow();
    hit = requireScreenHit(window, command.point, window);
  }
  return { command, field: action === 'input' ? inputField(hit) : null };
}

// Capture the editor before tapping: showing the keyboard can move it on screen.
function inputField(hit) {
  for (let view = hit; view; view = view.superview()) {
    if (typeof view.hasText === 'function' && typeof view.insertText_ === 'function') return view;
  }
  throw driveError('INVALID_TARGET', 'target is not an editable field');
}

export { prepareInputCommand };
