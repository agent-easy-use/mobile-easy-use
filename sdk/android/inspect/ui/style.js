import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';
import { visibilityNow } from '../../element/state.js';
import { pixelInfo, projectToScreen } from './layout.js';

function transform(view) {
  const result = {};
  const tx = view.getTranslationX(), ty = view.getTranslationY(), tz = view.getTranslationZ();
  const sx = view.getScaleX(), sy = view.getScaleY();
  const rotation = view.getRotation(), rx = view.getRotationX(), ry = view.getRotationY();
  if (tx) result.translationX = tx;
  if (ty) result.translationY = ty;
  if (tz) result.translationZ = tz;
  if (sx !== 1) result.scaleX = sx;
  if (sy !== 1) result.scaleY = sy;
  if (rotation) result.rotation = rotation;
  if (rx) result.rotationX = rx;
  if (ry) result.rotationY = ry;
  if (sx !== 1 || sy !== 1 || rotation || rx || ry) {
    result.pivotX = view.getPivotX();
    result.pivotY = view.getPivotY();
  }
  return result;
}

function hex(argb) {
  return '#' + (argb >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

// Report the active solid fill, never infer a single color from painted layers.
function backgroundColor(view) {
  const background = view.getBackground();
  if (!background) return undefined;
  const drawable = background.getCurrent();
  if (!drawable) return null;
  const Color = Java.use('android.graphics.drawable.ColorDrawable');
  if (Color.class.isInstance(drawable)) return hex(Java.cast(drawable, Color).getColor());
  const Gradient = Java.use('android.graphics.drawable.GradientDrawable');
  if (Gradient.class.isInstance(drawable)) {
    const colors = Java.cast(drawable, Gradient).getColor();
    if (colors) return hex(colors.getColorForState(drawable.getState(), colors.getDefaultColor()));
  }
  return null;
}

function visibility(view) {
  const { region, ...state } = visibilityNow(view);
  if (!region) return { ...state, visible: 'none' };
  // Android rounds the global visible rect to integer pixels. Compare against
  // the transformed screen bounds, not the unscaled local width and height.
  const bounds = projectToScreen(view.getRootView())(view);
  const clipped = region.x > Math.round(bounds.x) || region.y > Math.round(bounds.y) ||
    region.x + region.width < Math.round(bounds.x + bounds.width) ||
    region.y + region.height < Math.round(bounds.y + bounds.height);
  if (!clipped && !state.visibilityReason) return { ...state, visible: 'full' };
  return { ...state, visible: 'partial', visibleBounds: region,
    visibilityReason: state.visibilityReason ?? 'clipped' };
}

export async function style(target) {
  return runOnMainThread(() => {
    const view = requireView(target);
    const result = { className: view.$className, ...pixelInfo(view), ...visibility(view) };
    const background = backgroundColor(view);
    if (background !== undefined) result.backgroundColor = background;
    const changes = transform(view);
    if (Object.keys(changes).length) result.transform = changes;
    return result;
  });
}
