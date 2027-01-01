import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';
import { rect, pixels, scaleFor } from './geometry.js';

function edges(insets, scale) {
  const [top, left, bottom, right] = insets;
  return pixels({ top, left, bottom, right }, scale);
}

export async function layout(target) {
  return runOnMainThread(() => {
    const view = requireView(target), scale = scaleFor(view);
    const bounds = pixels(rect(view.bounds()), scale);
    const result = {
      className: view.$className, unit: 'px', scale, width: bounds.width, height: bounds.height,
      layoutMargins: edges(view.layoutMargins(), scale),
    };
    const safeArea = edges(view.safeAreaInsets(), scale);
    if (Object.values(safeArea).some(Boolean)) result.safeAreaInsets = safeArea;
    const [width, height] = view.intrinsicContentSize();
    const intrinsic = {};
    if (width >= 0 && width * scale !== bounds.width) intrinsic.width = width * scale;
    if (height >= 0 && height * scale !== bounds.height) intrinsic.height = height * scale;
    if (Object.keys(intrinsic).length) result.intrinsicContentSize = intrinsic;
    return result;
  });
}
