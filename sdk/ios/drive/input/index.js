import { requestController } from '../../../common/controller.js';
import { prepareInputCommand } from './input-target.js';
import { runOnMainThread } from '../../common/main-thread.js';

const INPUT_ACTION = 'ios.input.perform';
const INPUT_TIMEOUT_MS = 30000;

function failure(action, code, message) {
  return { ok: false, action, mode: 'semantic', error: { code, message } };
}

function errorCode(error) {
  const message = error instanceof Error ? error.message : String(error);
  const separator = message.indexOf(':');
  return separator > 0 ? message.slice(0, separator) : 'DRIVER_ERROR';
}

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
      const tap = await sendCommand({ ...command, action: 'click' }, expiresAt);
      if (!tap.ok) return { ...tap, action };
      command.clearFirst = await runOnMainThread(() => {
        if (Date.now() >= expiresAt) throw new Error('INPUT_TIMEOUT: input expired after focus tap');
        if (!field.isFirstResponder()) throw new Error('INVALID_TARGET: target did not receive focus');
        return Boolean(field.hasText());
      });
    }
    return await sendCommand(command, expiresAt);
  } catch (error) {
    return failure(action, errorCode(error), error instanceof Error ? error.message : String(error));
  } finally {
    if (field) await runOnMainThread(() => field.release());
  }
}

async function sendCommand(command, expiresAt) {
  if (Date.now() >= expiresAt) throw new Error('INPUT_TIMEOUT: input expired before dispatch');
  const reply = await requestController(INPUT_ACTION, {
    command: { ...command, expiresAt },
  }, expiresAt - Date.now() + 1000);
  if (!reply.ok) {
    const message = reply.responsePayload?.error?.message ?? 'XCTest input driver failed';
    return failure(
      command.action,
      reply.responsePayload?.error?.code ?? errorCode(new Error(message)),
      message,
    );
  }
  return reply.responsePayload;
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
