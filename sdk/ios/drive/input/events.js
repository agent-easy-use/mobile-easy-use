import ObjC from 'frida-objc-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { driveError } from '../error.js';
import { requireActiveApp } from './input-target.js';

const TAP_SECONDS = 0.05;
const DRAG_SECONDS = 0.3;
const TYPING_SPEED = 30;

// Gestures are serialized by dispatch(). Keep the native callback reachable
// until it returns, even when the caller has already received a timeout.
let pendingBlock = null;
let uncertain = false;

function required(object, selector) {
  if (typeof object?.[selector] !== 'function') {
    throw driveError('UNSUPPORTED_SYNTHESIS', `missing ${selector}`);
  }
}

// UIKit and the test daemon can observe the same transition at different times.
function validateForeground(orientation) {
  requireActiveApp();
  const Application = ObjC.classes.XCUIApplication;
  if (!Application) throw driveError('UNSUPPORTED_SYNTHESIS', 'XCUIApplication is unavailable');
  const bundleId = ObjC.classes.NSBundle.mainBundle().bundleIdentifier();
  const app = Application.alloc().initWithBundleIdentifier_(bundleId);
  try {
    if (Number(app.state()) !== 4) {
      throw driveError('TARGET_NOT_FOREGROUND', `${bundleId} is not running in foreground`);
    }
    if (Number(app.interfaceOrientation()) !== orientation) {
      throw driveError('INVALID_COORDINATES', 'interface orientation changed before dispatch');
    }
  } finally {
    app.release();
  }
}

function createPath({ action, point, gesture, duration, text }) {
  const Path = ObjC.classes.XCPointerEventPath;
  required(Path, 'alloc');
  let path = Path.alloc();
  try {
    if (action === 'input') {
      required(path, 'initForTextInput');
      path = path.initForTextInput();
      required(path, 'typeText_atOffset_typingSpeed_shouldRedact_');
      path.typeText_atOffset_typingSpeed_shouldRedact_(text, 0, TYPING_SPEED, true);
      return path;
    }

    const start = gesture ? [gesture.startX, gesture.startY] : [point.x, point.y];
    required(path, 'initForTouchAtPoint_offset_');
    path = path.initForTouchAtPoint_offset_(start, 0);
    let lift = action === 'longPress' ? duration / 1000 : TAP_SECONDS;
    if (action === 'scroll') {
      required(path, 'moveToPoint_atOffset_');
      lift += DRAG_SECONDS;
      path.moveToPoint_atOffset_(start, TAP_SECONDS);
      path.moveToPoint_atOffset_([gesture.endX, gesture.endY], lift);
    }
    required(path, 'liftUpAtOffset_');
    path.liftUpAtOffset_(lift);
    return path;
  } catch (error) {
    path?.release();
    throw error;
  }
}

function createEvent(command) {
  const Record = ObjC.classes.XCSynthesizedEventRecord;
  required(Record, 'alloc');
  const path = createPath(command);
  let event;
  try {
    event = Record.alloc();
    required(event, 'initWithName_interfaceOrientation_');
    event = event.initWithName_interfaceOrientation_(`MobileEasyUse ${command.action}`, command.orientation);
    required(event, 'addPointerEventPath_');
    event.addPointerEventPath_(path);
    return event;
  } catch (error) {
    event?.release();
    throw error;
  } finally {
    path.release();
  }
}

function submitEvent(sender, event, expiresAt) {
  return new Promise((resolve, reject) => {
    let timer;
    let completed = false;
    let retainedSender;

    function failUncertain(reason) {
      uncertain = true;
      reject(driveError('SYNTHESIS_UNCERTAIN', `${reason}; the event may still execute; reconnect the session`));
    }

    function complete(ok, errorPointer) {
      if (completed) return;
      completed = true;
      clearTimeout(timer);
      let error;
      try {
        if (!errorPointer.isNull()) error = driveError('SYNTHESIS_FAILED', String(new ObjC.Object(errorPointer)));
        else if (!ok) error = driveError('SYNTHESIS_FAILED', 'native event synthesis returned false');
      } catch (cause) { error = cause; }
      // Release only after returning from the native block, including late callbacks.
      runOnMainThread(() => {
        try {
          event.release();
          retainedSender.release();
        } finally {
          pendingBlock = null;
          Script.unpin();
        }
        if (error) throw error;
      }).then(resolve, reject);
    }

    try {
      pendingBlock = new ObjC.Block({ retType: 'void', argTypes: ['bool', 'pointer'], implementation: complete });
      // Preparing the record and querying XCTest may have consumed the budget.
      const remaining = expiresAt - Date.now();
      if (!Number.isFinite(remaining) || remaining <= 0) throw driveError('INPUT_TIMEOUT', 'input expired before event dispatch');
      timer = setTimeout(() => failUncertain('dispatch timed out'), remaining);
      retainedSender = sender.retain();
      Script.pin();
    } catch (error) {
      pendingBlock = null;
      clearTimeout(timer);
      retainedSender?.release();
      event.release();
      reject(error);
      return;
    }

    try {
      sender.synthesizeEvent_completion_(event, pendingBlock);
    } catch (error) {
      // A thrown invocation does not prove that XCTest discarded the callback.
      clearTimeout(timer);
      if (!completed) failUncertain(String(error));
    }
  });
}

export function synthesize(command, expiresAt) {
  return runOnMainThread(() => {
    if (uncertain) throw driveError('SYNTHESIS_UNCERTAIN', 'previous dispatch did not complete; reconnect the session');
    if (pendingBlock) throw driveError('INPUT_BUSY', 'another input event is still in progress');
    validateForeground(command.orientation);
    const Device = ObjC.classes.XCUIDevice;
    required(Device, 'sharedDevice');
    const device = Device.sharedDevice();
    required(device, 'eventSynthesizer');
    const sender = device.eventSynthesizer();
    required(sender, 'synthesizeEvent_completion_');
    return submitEvent(sender, createEvent(command), expiresAt);
  });
}
