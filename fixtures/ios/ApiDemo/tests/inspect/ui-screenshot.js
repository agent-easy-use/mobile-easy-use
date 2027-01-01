const { ui } = inspect;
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
    const target = 'api.menu.input';
    expect(await ui.isVisible(target)).toBe(true);
    const before = (await ui.tree(target, 0, 'screen')).bounds;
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
    expect(((await ui.tree(target, 0, 'screen')).bounds)).toEqual(before);
    const comparison = await requestController('screenshot.compare', { actualPath: marked.filePath,
      baselinePath: original.filePath, options: { maxDiffPixelRatio: 0 } });
    expect(comparison.ok).toBe(true);
    expect(comparison.responsePayload.diffPixelRatio).toBeGreaterThan(0);
    console.log(JSON.stringify({ original: original.filePath, highlighted: marked.filePath, targetBounds: before, highlight: marked.highlight }));
  });
});
