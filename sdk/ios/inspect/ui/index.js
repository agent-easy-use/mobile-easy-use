import { runOnMainThread } from '../../common/main-thread.js';
import { checkUiStateNow } from '../../element/state.js';
import { resolveView } from '../../element/target.js';
import { tree } from './tree.js';
import { layout } from './layout.js';
import { style } from './style.js';
import { screenshotElement, screenshotElementInWindow, screenshotWindow } from './screenshot.js';

const check = (target, state) => runOnMainThread(() => checkUiStateNow(resolveView(target), state));
export const ui = Object.freeze({
  isExisting: target => check(target, 'exists'),
  isVisible: target => check(target, 'visible'),
  isHidden: target => check(target, 'hidden'),
  isFocused: target => check(target, 'focused'),
  isEnabled: target => check(target, 'enabled'),
  tree, layout, style, screenshotElement, screenshotElementInWindow, screenshotWindow,
});
