import { validateTarget } from './target.js';

export function uiParams(values, operation) {
  if (
    !['exists', 'visible', 'hidden', 'focused', 'enabled', 'tree', 'layout', 'style', 'screenshot'].includes(operation)
  ) {
    throw new Error('Unknown UI operation: ' + operation);
  }
  const command = { operation };
  if (operation !== 'screenshot' || values.target !== undefined)
    command.target = validateTarget(values.target, operation);
  if (values.depth !== undefined) {
    if (operation !== 'tree') throw new Error('--depth requires inspect ui tree');
    command.depth = Number(values.depth);
    if (!/^\d+$/.test(values.depth) || command.depth > 64)
      throw new Error('--depth requires an integer from 0 to 64');
  }
  if (values.space !== undefined) {
    if (operation !== 'tree') throw new Error('--space requires inspect ui tree');
    if (!['local', 'parent', 'target', 'window', 'screen'].includes(values.space))
      throw new Error('Expected --space local, parent, target, window or screen');
    command.space = values.space;
  }
  if (values['in-window']) {
    if (operation !== 'screenshot' || command.target === undefined)
      throw new Error('--in-window requires inspect ui screenshot with --target');
    command.inWindow = true;
  }
  return command;
}
