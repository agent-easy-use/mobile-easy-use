import { parseTarget } from '../target.js';

export const uiOptions = {
  target: { type: 'string', multiple: true },
  depth: { type: 'string' },
  space: { type: 'string' },
  'in-window': { type: 'boolean' },
};
export const uiHelp = `meu inspect ui <exists|visible|hidden|focused|enabled> --target <identifier|JSON-path> [--session <id>]
       meu inspect ui tree --target <target> [--depth <0..64, default 3>] [--session <id>]
       meu inspect ui layout --target <target> [--space <local|parent|window|screen>] [--session <id>]
       meu inspect ui screenshot [--target <target> [--in-window]] [--session <id>]`;

export function uiParams(values, operation) {
  if (!['exists', 'visible', 'hidden', 'focused', 'enabled', 'tree', 'layout', 'screenshot'].includes(operation)) {
    throw new Error(uiHelp);
  }
  const command = { operation };
  if (operation !== 'screenshot' || values.target !== undefined) command.target = parseTarget(values.target, operation);
  if (values.depth !== undefined) {
    if (operation !== 'tree') throw new Error('--depth requires inspect ui tree');
    command.depth = Number(values.depth);
    if (!/^\d+$/.test(values.depth) || command.depth > 64) throw new Error('--depth requires an integer from 0 to 64');
  }
  if (values.space !== undefined) {
    if (operation !== 'layout') throw new Error('--space requires inspect ui layout');
    if (!['local', 'parent', 'window', 'screen'].includes(values.space)) throw new Error('Expected --space local, parent, window or screen');
    command.space = values.space;
  }
  if (values['in-window']) {
    if (operation !== 'screenshot' || command.target === undefined) throw new Error('--in-window requires inspect ui screenshot with --target');
    command.inWindow = true;
  }
  return command;
}
