import { driveError } from '../error.js';
import { errorMessage, safeEmit } from '../../common/index.js';
import Java from 'frida-java-bridge';
import { resolveView } from '../../element/target.js';

function resolveViewTarget(view) {
  let result;
  Java.performNow(() => {
    const androidView = view;
    if (typeof androidView.isAttachedToWindow === 'function'
      && !Boolean(androidView.isAttachedToWindow())) {
      throw driveError('VIEW_NOT_VISIBLE', 'View is detached');
    }
    if (typeof androidView.isShown === 'function' && !Boolean(androidView.isShown())) {
      throw driveError('VIEW_NOT_VISIBLE', 'View is not shown');
    }
    const width = Number(androidView.getWidth());
    const height = Number(androidView.getHeight());
    if (!(width > 0) || !(height > 0)) {
      throw driveError('VIEW_NOT_VISIBLE', 'View has empty bounds');
    }
    const location = Java.array('int', [0, 0]);
    androidView.getLocationOnScreen(location);
    const left = Number(location[0]?.value ?? location[0]);
    const top = Number(location[1]?.value ?? location[1]);
    if (!Number.isFinite(left) || !Number.isFinite(top)) {
      throw driveError('VIEW_NOT_VISIBLE', 'View location is unavailable');
    }
    result = {
      x: left + (width / 2),
      y: top + (height / 2),
      bounds: { left, top, right: left + width, bottom: top + height, width, height },
    };
  });
  return result;
}

function resolveInputTarget(target) {
  if (target !== null
    && typeof target === 'object'
    && !('$h' in target)
    && Number.isFinite(target.x)
    && Number.isFinite(target.y)) {
    if (target.x < 0 || target.y < 0) {
      throw driveError('INVALID_COORDINATES', 'coordinates must be non-negative');
    }
    return { x: Number(target.x), y: Number(target.y), bounds: null };
  }
  let view;
  try {
    view = resolveView(target);
  } catch (error) {
    throw driveError('INVALID_TARGET', errorMessage(error), { cause: error });
  }
  if (view === null) throw driveError('ELEMENT_NOT_FOUND', 'UI target was not found');
  return resolveViewTarget(view);
}

function delay(durationMs) {
  return new Promise((resolve) => setTimeout(resolve, durationMs));
}

function getDisplayBounds() {
  let bounds;
  Java.performNow(() => {
    const application = Java.use('android.app.ActivityThread').currentApplication();
    const service = application?.getSystemService('display');
    const DisplayManager = Java.use('android.hardware.display.DisplayManager');
    const manager = service ? Java.cast(service, DisplayManager) : null;
    const display = manager?.getDisplay(0);
    if (!display) {
      throw driveError('DISPLAY_UNAVAILABLE', 'Display 0 is unavailable');
    }
    const size = Java.use('android.graphics.Point').$new();
    display.getRealSize(size);
    bounds = { width: Number(size.x.value ?? size.x), height: Number(size.y.value ?? size.y) };
  });
  return bounds;
}

function getInputManager() {
  const application = Java.use('android.app.ActivityThread').currentApplication();
  if (!application) {
    throw new Error('Application is unavailable');
  }
  const service = application.getSystemService('input');
  const InputManager = Java.use('android.hardware.input.InputManager');
  const manager = service && Java.cast ? Java.cast(service, InputManager) : service;
  if (!manager?.injectInputEvent) {
    throw new Error('InputManager.injectInputEvent is unavailable');
  }
  return manager;
}

const INPUT_EVENT_INJECTION_MODE_ASYNC = 0;

function injectInputEvent(event, mode = INPUT_EVENT_INJECTION_MODE_ASYNC) {
  const manager = getInputManager();
  const injection = manager.injectInputEvent;
  const overload = typeof injection.overload === 'function'
    ? injection.overload('android.view.InputEvent', 'int')
    : null;
  const accepted = overload
    ? overload.call(manager, event, mode)
    : injection.call(manager, event, mode);
  if (!Boolean(accepted)) {
    throw driveError('INJECTION_REJECTED', 'InputManager rejected the event');
  }
}

function recycleInputEvent(event) {
  try {
    event?.recycle?.();
  } catch (error) {
    safeEmit('probe.cleanup_error', { resourceType: 'input-event', message: errorMessage(error) });
  }
}

function injectMotionEvent(
  downTime,
  eventTime,
  action,
  x,
  y,
  mode = INPUT_EVENT_INJECTION_MODE_ASYNC,
) {
  Java.performNow(() => {
    const MotionEvent = Java.use('android.view.MotionEvent');
    const InputDevice = Java.use('android.view.InputDevice');
    const motionEvent = MotionEvent.obtain(downTime, eventTime, action, x, y, 0);
    motionEvent.setSource(InputDevice.SOURCE_TOUCHSCREEN.value ?? InputDevice.SOURCE_TOUCHSCREEN);
    if (typeof motionEvent.setDisplayId === 'function') {
      motionEvent.setDisplayId(0);
    }
    try {
      injectInputEvent(motionEvent, mode);
    } finally {
      recycleInputEvent(motionEvent);
    }
  });
}

function uptimeMillis() {
  let uptime;
  Java.performNow(() => {
    uptime = Number(Java.use('android.os.SystemClock').uptimeMillis());
  });
  return uptime;
}

async function performPress(x, y, durationMs) {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    throw driveError('INVALID_ARGUMENT', 'press duration must be non-negative');
  }
  if (!Number.isFinite(x) || x < 0 || !Number.isFinite(y) || y < 0) {
    throw driveError('INVALID_COORDINATES', 'coordinates must be non-negative finite numbers');
  }
  const downTime = uptimeMillis();
  let downInjected = false;
  try {
    injectMotionEvent(downTime, downTime, 0, x, y);
    downInjected = true;
    await delay(durationMs);
    injectMotionEvent(downTime, uptimeMillis(), 1, x, y);
    downInjected = false;
  } finally {
    if (downInjected) {
      try {
        injectMotionEvent(downTime, uptimeMillis(), 3, x, y);
      } catch (_) {
      }
    }
  }
}

export {
  delay,
  getDisplayBounds,
  injectInputEvent,
  injectMotionEvent,
  performPress,
  recycleInputEvent,
  resolveInputTarget,
  uptimeMillis,
};
