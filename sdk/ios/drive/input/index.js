import { driveError } from '../error.js';
import { synthesize } from './events.js';
import { prepareInputCommand } from './input-target.js';
import { runOnMainThread } from '../../common/main-thread.js';

const INPUT_TIMEOUT_MS = 30000;

// Keep a focus tap, clear and text dispatch together if a script starts concurrent gestures.
let gestureTail = Promise.resolve();
function dispatch(action, target, parameters = {}) {
  const expiresAt = Date.now() + INPUT_TIMEOUT_MS - 1000;
  const operation = gestureTail.then(() => perform(action, target, parameters, expiresAt));
  gestureTail = operation.catch(() => {});
  return operation;
}

// Only the App can verify selection. XCTest may finish Command-A before the
// editor selects its text, and high-level keyboard APIs wait for App idleness.
function selectExistingText(field) {
  if (!field.isFirstResponder()) throw driveError('INVALID_TARGET', 'target did not receive focus');
  if (!field.hasText()) return false;
  if (typeof field.setSelectedTextRange_ !== 'function') {
    throw driveError('INVALID_TARGET', 'editor does not support text selection');
  }
  const start = field.beginningOfDocument();
  const end = field.endOfDocument();
  const range = field.textRangeFromPosition_toPosition_(start, end);
  if (!range) throw driveError('INVALID_TARGET', 'editor has no selectable text range');
  field.setSelectedTextRange_(range);
  const selection = field.selectedTextRange();
  if (!selection || Number(field.comparePosition_toPosition_(selection.start(), start)) !== 0
      || Number(field.comparePosition_toPosition_(selection.end(), end)) !== 0) {
    throw driveError('INVALID_TARGET', 'editor did not select all text');
  }
  return true;
}

async function perform(action, target, parameters, expiresAt) {
  let field;
  try {
    const command = await runOnMainThread(() => {
      const prepared = prepareInputCommand(action, target, parameters);
      field = prepared.field?.retain();
      return prepared.command;
    });
    if (action === 'input') {
      await synthesize({ ...command, action: 'click' }, expiresAt);
      const needsClear = await runOnMainThread(() => {
        if (Date.now() >= expiresAt) throw driveError('INPUT_TIMEOUT', 'input expired after focus tap');
        return selectExistingText(field);
      });
      if (needsClear) {
        // Send a real Delete event so editing delegates can accept or reject it.
        await synthesize({ ...command, text: '\u007f' }, expiresAt);
        await runOnMainThread(() => {
          if (!field.isFirstResponder() || field.hasText()) {
            throw driveError('INVALID_TARGET', 'editor lost focus or rejected deletion');
          }
        });
      }
      if (!command.text.length) return;
    }
    await synthesize(command, expiresAt);
  } catch (error) {
    error.code ??= 'INPUT_FAILED';
    throw error;
  } finally {
    if (field) await runOnMainThread(() => field.release());
  }
}

async function click(target) {
  return dispatch('click', target);
}

async function input(target, text) {
  return dispatch('input', target, { text });
}

async function scroll(target, direction) {
  return dispatch('scroll', target, { direction, distance: 300 });
}

async function longPress(target) {
  return dispatch('longPress', target, { duration: 600 });
}

export { click, input, longPress, scroll };
