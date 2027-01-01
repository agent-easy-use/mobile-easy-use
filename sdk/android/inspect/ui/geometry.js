import Java from 'frida-java-bridge';

export function localBounds(view) {
  return { x: 0, y: 0, width: Number(view.getWidth()), height: Number(view.getHeight()) };
}

export function pixelInfo(view) {
  const density = Number(view.getResources().getDisplayMetrics().density.value);
  if (!(density > 0)) throw new Error('View density is unavailable');
  return { unit: 'px', density };
}

function mapped(view, matrix) {
  const rect = Java.use('android.graphics.RectF').$new(0, 0, view.getWidth(), view.getHeight());
  matrix.mapRect(rect);
  const x = Number(rect.left.value), y = Number(rect.top.value);
  return { x, y, width: Number(rect.right.value) - x, height: Number(rect.bottom.value) - y };
}

// Global matrices use the same root coordinate frame. Converting with the inverse
// destination matrix preserves rotations/scales rather than transforming an AABB twice.
function globalMatrix(view) {
  const matrix = Java.use('android.graphics.Matrix').$new();
  view.transformMatrixToGlobal(matrix);
  return matrix;
}

function projectInto(destination) {
  const inverse = Java.use('android.graphics.Matrix').$new();
  if (!globalMatrix(destination).invert(inverse)) throw new Error('Destination transform is not invertible');
  const matrix = Java.use('android.graphics.Matrix').$new();
  return view => {
    matrix.setConcat(inverse, globalMatrix(view));
    return mapped(view, matrix);
  };
}

export function projectToScreen(root) {
  const origin = Java.array('float', [0, 0]);
  globalMatrix(root).mapPoints(origin);
  const location = Java.array('int', [0, 0]);
  root.getLocationOnScreen(location);
  const dx = Number(location[0]) - Number(origin[0]), dy = Number(location[1]) - Number(origin[1]);
  return view => {
    const matrix = globalMatrix(view);
    matrix.postTranslate(dx, dy);
    return mapped(view, matrix);
  };
}

export function attachedRoot(view) {
  if (!view.isAttachedToWindow()) throw new Error('View is not attached to a window');
  return view.getRootView();
}

export function treeBounds(root, space) {
  switch (space) {
    case 'local': return localBounds;
    case 'target': return projectInto(root);
    case 'parent': {
      const View = Java.use('android.view.View');
      return view => {
        const parent = view.getParent();
        return parent && View.class.isInstance(parent)
          ? projectInto(Java.cast(parent, View))(view) : localBounds(view);
      };
    }
    case 'window': {
      const decor = attachedRoot(root);
      const offset = Java.array('int', [0, 0]);
      decor.getLocationInWindow(offset);
      const project = projectInto(decor);
      return view => {
        const box = project(view);
        return { ...box, x: box.x + Number(offset[0]), y: box.y + Number(offset[1]) };
      };
    }
    case 'screen': return projectToScreen(attachedRoot(root));
    default: throw new TypeError('Invalid tree space');
  }
}

export function windowGeometry(root, view, highlight) {
  if (!root || !root.isAttachedToWindow()) throw new Error('App window is unavailable');
  const targetBounds = view ? projectInto(root)(view) : null;
  const bounds = localBounds(root);
  if (bounds.width <= 0 || bounds.height <= 0) throw new Error('App window has empty bounds');
  const location = Java.array('int', [0, 0]);
  root.getLocationOnScreen(location);
  return {
    screenX: Number(location[0]), screenY: Number(location[1]),
    pixelsPerUnit: Number(root.getResources().getDisplayMetrics().density.value),
    sourceBounds: bounds, targetBounds: highlight ? targetBounds : null,
  };
}
