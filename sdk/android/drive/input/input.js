import { driveError } from '../error.js';
import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { waitUntil } from '../wait.js';
import { findFocusedRootView } from '../../element/query.js';
import { delay, performPress, resolveInputTarget } from './utils.js';

function focusedField(resolved) {
  const focused = findFocusedRootView()?.findFocus();
  if (!focused) throw driveError('INVALID_TARGET', 'no focused view after tap');
  const { left, top, right, bottom } = resolveInputTarget(focused).bounds;
  if (resolved.x < left || resolved.x >= right || resolved.y < top || resolved.y >= bottom) {
    throw driveError('INVALID_TARGET', 'focused field is outside the target point');
  }
  const TextView = Java.use('android.widget.TextView');
  if (!TextView.class.isInstance(focused) || !focused.isEnabled()) {
    throw driveError('UNSUPPORTED_INPUT', 'Expected an editable Android TextView');
  }
  return Java.cast(focused, TextView);
}

async function inputIntoTarget(target, text) {
  if (typeof text !== 'string') throw driveError('INVALID_ARGUMENT', 'text must be a string');
  const resolved = resolveInputTarget(target);
  await performPress(resolved.x, resolved.y, 16);
  await delay(50);

  await runOnMainThread(() => commitInput(resolved, text));
}

async function commitInput(resolved, text) {
  const field = focusedField(resolved);
  const connection = field.onCreateInputConnection(Java.use('android.view.inputmethod.EditorInfo').$new());
  if (!connection) throw driveError('UNSUPPORTED_INPUT', 'The editor has no InputConnection');

  try {
    // A composing region takes precedence over the selection in commitText.
    if (!connection.finishComposingText()) throw driveError('UNSUPPORTED_INPUT', 'Cannot finish composing text');
    if (field.length()) {
      if (!connection.setSelection(0, field.length()) ||
          !connection.commitText(Java.use('java.lang.String').$new(''), 1)) {
        throw driveError('INPUT_CLEAR_FAILED', 'The editor rejected clearing its text');
      }
      if (field.length()) await waitForClear(field);
    }
    if (!text) return;
    await runOnMainThread(() => {
      if (!field.equals(focusedField(resolved))) throw driveError('INVALID_TARGET', 'Input focus changed');
      const value = Java.use('java.lang.String').$new(text);
      if (!connection.commitText(value, 1) || !value.contentEquals(field.getText())) {
        throw driveError('UNSUPPORTED_INPUT', 'The editor rejected or changed the supplied text');
      }
    });
  } finally {
    await runOnMainThread(() => connection.closeConnection());
  }
}

async function waitForClear(field) {
  try {
    await waitUntil(() => runOnMainThread(() => field.length() === 0), { intervalMs: 200, timeoutMs: 2000 });
  } catch (error) {
    if (error.code !== 'TIMEOUT') throw error;
    throw driveError('INPUT_CLEAR_FAILED', 'existing text did not clear within 2000 ms', { cause: error });
  }
}

export { inputIntoTarget };
