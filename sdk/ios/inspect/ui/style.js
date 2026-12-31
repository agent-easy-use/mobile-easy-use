import { runOnMainThread } from '../../common/main-thread.js';
import { requireView } from '../../element/target.js';
import { visibilityNow } from '../../element/state.js';
import { pixels, scaleFor } from './layout.js';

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
    return result;
  });
}
