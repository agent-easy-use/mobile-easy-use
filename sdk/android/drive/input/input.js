import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { waitUntil } from '../wait.js';
import { findFocusedRootView } from '../../element/query.js';
import {
  delay,
  injectInputEvent,
  performPress,
  recycleInputEvent,
  resolveInputTarget,
  runInputAction,
  uptimeMillis,
} from './utils.js';

function requireInputText(text) {
  if (typeof text !== 'string') {
    throw new Error('INVALID_ARGUMENT: text must be a string');
  }
}

function focusedTextLength(resolved) {
  const focused = findFocusedRootView()?.findFocus();
  if (!focused) throw new Error('INVALID_TARGET: no focused view after tap');
  const { left, top, right, bottom } = resolveInputTarget(focused).bounds;
  if (resolved.x < left || resolved.x >= right || resolved.y < top || resolved.y >= bottom) {
    throw new Error('INVALID_TARGET: focused field is outside the target point');
  }
  const TextView = Java.use('android.widget.TextView');
  if (!TextView.class.isInstance(focused)) return null;
  const field = Java.cast(focused, TextView);
  return field.getEditableText() === null ? null : field.length();
}

function clearKeys() {
  const KeyEvent = Java.use('android.view.KeyEvent');
  const source = Java.use('android.view.InputDevice').SOURCE_KEYBOARD.value;
  const now = uptimeMillis();
  function keyPair(code, modifiers) {
    return [KeyEvent.ACTION_DOWN.value, KeyEvent.ACTION_UP.value].map(action =>
      KeyEvent.$new(now, now, action, code, 0, modifiers, -1, 0, 0, source));
  }
  return [
    ...keyPair(KeyEvent.KEYCODE_A.value, KeyEvent.META_CTRL_ON.value),
    ...keyPair(KeyEvent.KEYCODE_DEL.value, 0),
  ];
}

function textEvents(text) {
  if (!text.length) return [];
  const keyboard = Java.use('android.view.KeyCharacterMap').load(-1);
  const events = keyboard.getEvents(Java.array('char', text.split('')));
  if (!events) throw new Error('Input text cannot be represented as key events');
  return Array.from(events);
}

function injectKeys(events) {
  for (const event of events) {
    if (typeof event.setDisplayId === 'function') event.setDisplayId(0);
    injectInputEvent(event);
  }
}

function inputIntoTarget(target, text) {
  return runInputAction('input', async () => {
    requireInputText(text);
    const resolved = resolveInputTarget(target);
    const events = textEvents(text);
    let clearing = [];
    try {
      const press = await performPress(resolved.x, resolved.y, 16);
      await delay(50);
      const length = await runOnMainThread(() => focusedTextLength(resolved));
      if (length !== 0) {
        clearing = clearKeys();
        injectKeys(clearing);
        // Android delivers keys asynchronously. Wait for an observable edit before typing.
        if (length !== null && text.length > 0) {
          const cleared = await waitUntil(
            () => runOnMainThread(() => focusedTextLength(resolved) === 0),
            { intervalMs: 200, timeoutMs: 2000 },
          );
          if (!cleared.ok) throw new Error('INPUT_CLEAR_FAILED: existing text did not clear within 2000 ms');
        }
      }
      injectKeys(events);
      return {
        x: resolved.x,
        y: resolved.y,
        displayId: press.displayId,
        targetType: resolved.targetType,
        resourceId: resolved.resourceId,
        textLength: text.length,
        injectedEvents: press.injectedEvents + clearing.length + events.length,
      };
    } finally {
      for (const event of [...clearing, ...events]) recycleInputEvent(event);
    }
  });
}

export { inputIntoTarget };
