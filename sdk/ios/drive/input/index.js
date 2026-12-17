import { driveError } from '../error.js';
import { requestController } from '../../../common/controller.js';
import { prepareInputCommand } from './input-target.js';
import { runOnMainThread } from '../../common/main-thread.js';

const INPUT_ACTION = 'ios.input.perform';
const INPUT_TIMEOUT_MS = 30000;

// Keep a focus tap, clear and text dispatch together if a script starts concurrent gestures.
let gestureTail = Promise.resolve();
function dispatch(action, target, parameters = {}) {
  const expiresAt = Date.now() + INPUT_TIMEOUT_MS - 1000;
  const operation = gestureTail.then(() => perform(action, target, parameters, expiresAt));
  gestureTail = operation.catch(() => {});
  return operation;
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
      await sendCommand({ ...command, action: 'click' }, expiresAt);
      command.clearFirst = await runOnMainThread(() => {
        if (Date.now() >= expiresAt) throw driveError('INPUT_TIMEOUT', 'input expired after focus tap');
        if (!field.isFirstResponder()) throw driveError('INVALID_TARGET', 'target did not receive focus');
        return Boolean(field.hasText());
      });
    }
    await sendCommand(command, expiresAt);
  } catch (error) {
    error.code ??= 'DRIVER_ERROR';
    throw error;
  } finally {
    if (field) await runOnMainThread(() => field.release());
  }
}

async function sendCommand(command, expiresAt) {
  if (Date.now() >= expiresAt) throw driveError('INPUT_TIMEOUT', 'input expired before dispatch');
  const reply = await requestController(INPUT_ACTION, {
    command: { ...command, expiresAt },
  }, expiresAt - Date.now() + 1000);
  if (!reply.ok || !reply.responsePayload?.ok) {
    const error = reply.responsePayload?.error;
    throw driveError(error?.code ?? 'DRIVER_ERROR', error?.message ?? 'XCTest input driver failed');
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
