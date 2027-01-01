import ObjC from 'frida-objc-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';
import { visibilityNow } from '../../element/state.js';
import { pixels, scaleFor } from './geometry.js';

function colorHex(color, traits) {
  const resolved = color.resolvedColorWithTraitCollection_(traits);
  const rgba = Memory.alloc(32);
  if (!resolved.getRed_green_blue_alpha_(rgba, rgba.add(8), rgba.add(16), rgba.add(24))) return null;
  const bytes = [24, 0, 8, 16].map(offset => {
    const component = Math.max(0, Math.min(1, rgba.add(offset).readDouble()));
    return Math.round(component * 255).toString(16).padStart(2, '0');
  });
  return '#' + bytes.join('').toUpperCase();
}

function textStyle(view, scale) {
  const { UILabel, UIButton, UITextField, UITextView } = ObjC.classes;
  const button = view.isKindOfClass_(UIButton);
  const field = view.isKindOfClass_(UITextField);
  if (field || view.isKindOfClass_(UITextView)) {
    if (view.isSecureTextEntry()) return;
  } else if (!button && !view.isKindOfClass_(UILabel)) {
    return;
  }
  const content = button ? view.currentTitle() : view.text();
  if (button && !content) return;
  const text = { content: content?.toString() ?? '' };
  if (field && !text.content) {
    const placeholder = view.placeholder()?.toString();
    if (placeholder) text.placeholder = placeholder;
  }
  const source = button ? view.titleLabel() : view;
  const font = source?.font();
  if (font) text.fontSize = Number(font.pointSize()) * scale;
  let color = button ? view.currentTitleColor() : view.textColor();
  if (view.isKindOfClass_(UILabel) && view.isHighlighted()) {
    color = view.highlightedTextColor() ?? color;
  }
  if (color) text.color = colorHex(color, view.traitCollection());
  return text;
}

const contentModes = [
  'scaleToFill', 'scaleAspectFit', 'scaleAspectFill', 'redraw', 'center',
  'top', 'bottom', 'left', 'right', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight',
];
const imageWidth = new NativeFunction(Module.getGlobalExportByName('CGImageGetWidth'), 'ulong', ['pointer']);
const imageHeight = new NativeFunction(Module.getGlobalExportByName('CGImageGetHeight'), 'ulong', ['pointer']);

function imageStyle(view) {
  if (!view.isKindOfClass_(ObjC.classes.UIImageView)) return;
  const image = { contentMode: contentModes[Number(view.contentMode())] };
  if (view.isAnimating()) return image;
  const source = (view.isHighlighted() && view.highlightedImage()) || view.image();
  if (!source) return;
  const bitmap = source.CGImage();
  if (bitmap && !bitmap.isNull()) {
    image.bitmapWidth = Number(imageWidth(bitmap));
    image.bitmapHeight = Number(imageHeight(bitmap));
  }
  return image;
}

export async function style(target) {
  return runOnMainThread(() => {
    const view = requireView(target);
    const traits = view.traitCollection();
    const scale = view.window() ? scaleFor(view) : Number(traits.displayScale()) || Number(view.contentScaleFactor());
    const { region, ...state } = visibilityNow(view);
    const result = {
      className: view.$className, unit: 'px', scale, ...state,
      visible: !region ? 'none' : state.visibilityReason ? 'partial' : 'full',
    };
    if (result.visible === 'partial') result.visibleBounds = pixels(region, scale);
    const background = view.backgroundColor();
    if (background) result.backgroundColor = colorHex(background, traits);
    const [a, b, c, d, tx, ty] = view.transform();
    if (a !== 1 || b || c || d !== 1 || tx || ty) {
      result.transform = { a, b, c, d, tx: tx * scale, ty: ty * scale };
    }

    // Add styles for other control types here as needed.
    const text = textStyle(view, scale);
    if (text) result.text = text;
    const image = imageStyle(view);
    if (image) result.image = image;
    return result;
  });
}
