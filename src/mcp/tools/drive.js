import * as help from '../../help/drive.js';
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
  description: 'Use a control identifier, a temporary meuId from inspect.ui.tree (e.g. "meuId::12"), a UI path, or a screen point such as {"x":180,"y":320} (Android pixels, iOS points). Run "meu help target" for examples.',
};
function driveTool(action, description, inputSchema) {
  return {
    name: 'drive.' + (action === 'long-press' ? 'longPress' : action),
    description,
    inputSchema,
    async run(client, options) {
      const params = buildCommand({ ...options, action });
      const timeoutMs = action === 'wait'
        ? (params.command.timeoutMs ?? help.wait.defaultTimeoutMs) + 1000
        : undefined;
      const response = await client.requestWithServer('execCommand', params, timeoutMs);
      return response.ok ? { ok: true, result: {} } : response;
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
