import { treeBounds } from './helpers/ui-scene.js';
import Java from 'frida-java-bridge';
// Native root lookup prepares the fixture; inspection uses the public SDK.
import { findFocusedRootView } from '../../../../../sdk/android/element/query.js';
const { ui } = inspect;
const { runOnMainThread } = common;
import { requestController } from '../../../../../sdk/common/controller.js';
const { describe, test, expect, run } = Test.create();
export { run };

// Use the existing home-page control: no fixture overlay or changes to the UI.
describe('inspect.ui existing page screenshot', () => {
  test('window screenshot includes the screen origin and image dimensions', async () => {
    const image = await ui.screenshotWindow();
    expect(Object.keys(image).sort()).toEqual(['filePath', 'height', 'screenX', 'screenY', 'width']);
    expect(Number.isFinite(image.screenX)).toBe(true);
    expect(Number.isFinite(image.screenY)).toBe(true);
    expect(image.width).toBeGreaterThan(0);
    expect(image.height).toBeGreaterThan(0);
  });
  test('highlights the existing ApiDemo Input control in its original position', async () => {
    const target = await runOnMainThread(() => {
      const root = findFocusedRootView();
      const context = root.getContext();
      const id = context.getResources().getIdentifier('api_menu_input', 'id', context.getPackageName());
      const view = root.findViewById(id);
      if (!view) throw new Error('ApiDemo Input card is unavailable; open the home page');
      return Java.retain(view);
    });
    try {
      expect(await ui.isVisible(target)).toBe(true);
      const before = await treeBounds(target, 'screen');
      const original = await ui.screenshotWindow();
      const marked = await ui.screenshotElementInWindow(target);
      const unmarked = await ui.screenshotElementInWindow(target, false);
      expect('highlight' in unmarked).toBe(false);
      expect(unmarked.screenX).toBe(marked.screenX);
      expect(unmarked.screenY).toBe(marked.screenY);
      const unchanged = await requestController('screenshot.compare', { actualPath: unmarked.filePath, baselinePath: original.filePath, options: { maxDiffPixelRatio: 0 } });
      expect(unchanged.ok).toBe(true);
      expect(unchanged.responsePayload.matches).toBe(true);
      expect(marked.width).toBe(original.width);
      expect(marked.height).toBe(original.height);
      expect('highlight' in original).toBe(false);
      expect(marked.highlight.x).toBe(Math.floor(before.x - marked.screenX));
      expect(marked.highlight.y).toBe(Math.floor(before.y - marked.screenY));
      expect((await treeBounds(target, 'screen'))).toEqual(before);
      const comparison = await requestController('screenshot.compare', { actualPath: marked.filePath,
        baselinePath: original.filePath, options: { maxDiffPixelRatio: 0 } });
      expect(comparison.ok).toBe(true);
      expect(comparison.responsePayload.diffPixelRatio).toBeGreaterThan(0);
      console.log(JSON.stringify({ original: original.filePath, highlighted: marked.filePath, targetBounds: before, highlight: marked.highlight }));
    } finally {
      target.$dispose();
    }
  });
});
