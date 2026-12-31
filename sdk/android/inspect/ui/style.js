import Java from 'frida-java-bridge';
import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';
import { pixelInfo } from './layout.js';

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

function clipping(view) {
  const result = {};
  const ViewGroup = Java.use('android.view.ViewGroup');
  if (ViewGroup.class.isInstance(view)) {
    const group = Java.cast(view, ViewGroup);
    result.clipChildren = group.getClipChildren();
    result.clipToPadding = group.getClipToPadding();
  }
  const rect = view.getClipBounds();
  if (rect) {
    result.clipBounds = {
      x: rect.left.value, y: rect.top.value, width: rect.width(), height: rect.height(),
    };
  }
  return result;
}

export async function style(target) {
  return runOnMainThread(() => {
    const view = requireView(target);
    const result = { className: view.$className, ...pixelInfo(view) };
    const changes = transform(view);
    if (Object.keys(changes).length) result.transform = changes;
    const clip = clipping(view);
    if (Object.keys(clip).length) result.clipping = clip;
    return result;
  });
}
