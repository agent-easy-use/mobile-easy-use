import { runOnMainThread } from '../common/main-thread.js';
import { inputClick } from './input/click.js';
import { inputLongPress } from './input/longpress.js';
import { inputIntoTarget } from './input/input.js';
import { inputScroll } from './input/scroll.js';
import { waitForUi, waitUntil } from './wait.js';

// Input resolves its target before the first await. Schedule that phase on main;
// the returned Promise does not block the main thread during gesture completion.
async function dispatch(work) {
  try {
    await runOnMainThread(work);
  } catch (error) {
    // Android framework errors may arrive without an SDK error code.
    if (!error.code) {
      error.code = /SecurityException|permission/i.test(String(error)) ? 'PERMISSION_DENIED' : 'BACKEND_UNAVAILABLE';
    }
    throw error;
  }
}

export const drive = Object.freeze({
  click: target => dispatch(() => inputClick(target)),
  longPress: target => dispatch(() => inputLongPress(target)),
  input: (target, text) => dispatch(() => inputIntoTarget(target, text)),
  scroll: (target, direction) => dispatch(() => inputScroll(target, direction)),
  wait: waitForUi,
  waitUntil,
});
