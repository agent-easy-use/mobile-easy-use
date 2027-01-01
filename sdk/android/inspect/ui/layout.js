import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';
import { localBounds, pixelInfo } from './geometry.js';

function padding(view) {
  return { left: view.getPaddingLeft(), top: view.getPaddingTop(),
    right: view.getPaddingRight(), bottom: view.getPaddingBottom() };
}

function dimension(n) {
  return n === -1 ? 'match_parent' : n === -2 ? 'wrap_content' : n;
}

export async function layout(target) {
  return runOnMainThread(() => {
    const view = requireView(target);
    const bounds = localBounds(view);
    const params = view.getLayoutParams();
    const result = {
      className: view.$className, ...pixelInfo(view), width: bounds.width, height: bounds.height,
      padding: padding(view),
    };
    if (params) {
      result.layoutParams = {
        width: dimension(params.width.value),
        height: dimension(params.height.value),
      };
    }
    const minWidth = view.getMinimumWidth();
    const minHeight = view.getMinimumHeight();
    if (minWidth > 0) result.minWidth = minWidth;
    if (minHeight > 0) result.minHeight = minHeight;
    return result;
  });
}
