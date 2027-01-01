import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';
import { visibilityNow } from '../../element/state.js';
import { pixelInfo, projectToScreen } from './geometry.js';
import { isPasswordField } from './text.js';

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

function textStyle(view) {
  const TextView = Java.use('android.widget.TextView');
  if (!TextView.class.isInstance(view)) return;
  const target = Java.cast(view, TextView);
  if (isPasswordField(target, Java.use('android.text.method.PasswordTransformationMethod'))) return;

  const text = {
    content: target.getText().toString(),
    fontSize: target.getTextSize(),
    color: hex(target.getCurrentTextColor()),
  };
  if (!text.content) {
    const placeholder = target.getHint()?.toString();
    // getLayout() describes the empty input, not the hint.
    if (placeholder) return { ...text, placeholder };
  }
  const layout = target.getLayout();
  if (!layout) return text;

  text.lineCount = layout.getLineCount();
  text.lineWidths = [];
  let raw, displayed = '', offset = 0;
  for (let i = 0; i < text.lineCount; i++) {
    text.lineWidths.push(layout.getLineWidth(i));
    const count = layout.getEllipsisCount(i);
    if (!count) continue;

    // Layout already inserted the native ellipsis. Strip only its padding,
    // preserving any U+FEFF outside the ellipsized range.
    raw ??= layout.getText().toString();
    const start = layout.getLineStart(i) + layout.getEllipsisStart(i);
    displayed += raw.slice(offset, start) + raw.slice(start, start + count).replace(/\uFEFF/g, '');
    offset = start + count;
  }
  text.ellipsized = raw !== undefined;
  if (text.ellipsized) {
    // Explicit newlines can leave unlaid paragraphs in the backing string.
    text.displayedText = displayed + raw.slice(offset, layout.getLineEnd(text.lineCount - 1));
  }
  return text;
}

function imageStyle(view) {
  const ImageView = Java.use('android.widget.ImageView');
  if (!ImageView.class.isInstance(view)) return;
  const target = Java.cast(view, ImageView);
  const drawable = target.getDrawable();
  if (!drawable) return;
  const image = { scaleType: target.getScaleType().name().toString() };
  const current = drawable.getCurrent();
  const BitmapDrawable = Java.use('android.graphics.drawable.BitmapDrawable');
  if (current && BitmapDrawable.class.isInstance(current)) {
    const bitmap = Java.cast(current, BitmapDrawable).getBitmap();
    if (bitmap && !bitmap.isRecycled()) {
      image.bitmapWidth = bitmap.getWidth();
      image.bitmapHeight = bitmap.getHeight();
    }
  }
  return image;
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

    // Add styles for other control types here as needed.
    const text = textStyle(view);
    if (text) result.text = text;
    const image = imageStyle(view);
    if (image) result.image = image;
    return result;
  });
}
