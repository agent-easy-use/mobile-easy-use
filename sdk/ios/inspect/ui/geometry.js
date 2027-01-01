import { rectValue } from '../../common/geometry.js';

export function rect(rectangle) {
  const value = rectValue(rectangle);
  if (!value) throw new Error('Invalid UIKit rectangle');
  return value;
}

export function pixels(rectangle, scale) {
  return Object.fromEntries(Object.entries(rectangle).map(([key, value]) => [key, value * scale]));
}

export function windowFor(view) {
  const window = view.window();
  if (window === null) throw new Error('UIView is not attached to a window');
  return window;
}

export function scaleFor(view) {
  const scale = Number(windowFor(view).screen().scale());
  if (!(scale > 0)) throw new Error('UIView screen scale is unavailable');
  return scale;
}

function boundsInView(view, reference, scale) {
  return pixels(rect(view.convertRect_toView_(view.bounds(), reference)), scale);
}

function boundsOnScreen(view, screen, scale) {
  return pixels(rect(view.convertRect_toCoordinateSpace_(view.bounds(), screen)), scale);
}

export function treeBounds(root, space) {
  const scale = scaleFor(root);
  const local = view => pixels(rect(view.bounds()), scale);
  const relative = (view, reference) => boundsInView(view, reference, scale);
  switch (space) {
    case 'local': return local;
    case 'target': return view => relative(view, root);
    case 'parent':
      return view => {
        const parent = view.superview();
        return parent ? relative(view, parent) : local(view);
      };
    case 'window': {
      const window = windowFor(root);
      return view => relative(view, window);
    }
    case 'screen': {
      const screen = windowFor(root).screen().coordinateSpace();
      return view => boundsOnScreen(view, screen, scale);
    }
    default: throw new TypeError('Invalid tree space');
  }
}

export function windowGeometry(window, view, highlight) {
  const bounds = rect(window.bounds()), scale = Number(window.screen().scale());
  if (!(scale > 0) || bounds.width <= 0 || bounds.height <= 0) throw new Error('App window has invalid geometry');
  const screen = boundsOnScreen(window, window.screen().coordinateSpace(), scale);
  return {
    screenX: screen.x, screenY: screen.y, pixelsPerUnit: scale,
    sourceBounds: pixels(bounds, scale),
    targetBounds: highlight ? boundsInView(view, window, scale) : null,
  };
}
