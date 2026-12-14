import * as help from '../../help/drive.js';
import { requestWithServer } from '../../client/lifecycle.js';
import { buildCommand } from '../../client/commands/drive.js';
import { locator, states, sessionArguments } from '../schema.js';

const point = {
  type: 'object',
  properties: { x: { type: 'number', minimum: 0 }, y: { type: 'number', minimum: 0 } },
  required: ['x', 'y'],
  additionalProperties: false,
};
const ms = { type: 'integer', minimum: 1, maximum: 2147483647 };

const target = {
  anyOf: [locator, point],
  description: 'Use a control identifier, a UI path, or a screen point such as {"x":180,"y":320} (Android pixels, iOS points). Call help with {"topic":"target"} for syntax and examples.',
};
function driveTool(action, description, inputSchema) {
  return {
    name: 'drive.' + (action === 'long-press' ? 'longPress' : action),
    description,
    inputSchema,
    async run(port, options) {
      const params = buildCommand({ ...options, action });
      const response = await requestWithServer(port, 'execCommand', params, params.command.timeoutMs);
      if (!response.ok) return response;
      if (response.result?.ok === false) return { ok: false, error: response.result.error };
      return { ok: true, result: { result: response.result } };
    },
  };
}

export const driveTools = [
  driveTool('click', `${help.click.summary} ${help.click.result} Use drive.wait for this check.`, sessionArguments({ target })),
  driveTool('long-press', `${help.longPress.summary} Use drive.wait to confirm a menu item appeared.`, sessionArguments({ target })),
  driveTool('input', help.input.summary, sessionArguments({
    target,
    text: { type: 'string', description: help.input.text },
  })),
  driveTool('scroll', `${help.scroll.summary} Check the desired item’s visibility after the swipe.`, sessionArguments({
    target,
    direction: { enum: ['up', 'down', 'left', 'right'], description: help.scroll.direction },
  })),
  driveTool('wait', `${help.wait.summary} ${help.wait.result}`, sessionArguments({
    target: locator,
    state: { enum: states, description: help.wait.state },
    'timeout-ms': { ...ms, default: help.wait.defaultTimeoutMs, description: help.wait.timeout },
    'interval-ms': { ...ms, default: help.wait.defaultIntervalMs, description: help.wait.interval },
  }, ['target', 'state'])),
];
