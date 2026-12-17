import { openScene, returnHome, readInputText, readLongPressCount, readOffset } from './helpers/input-scene.js';
const { describe, test, afterEach, expect, run } = Test.create();
export { run };
describe('drive input gestures', () => {
  afterEach(returnHome);
  test('text input focuses the field and reaches the native text control', async () => {
    const target = 'api.input.text';
    await openScene("text", target);
    expect(await readInputText()).toBe('');
    await drive.input(target, 'ApiDemo 123');
    await drive.waitUntil(async () => (await readInputText()) === 'ApiDemo 123');
    const actualText = await readInputText();
    expect(actualText).toBe('ApiDemo 123');
    await drive.wait(target, 'focused');
    expect(await inspect.ui.isFocused(target)).toBe(true);
    for (const text of ['replacement', '', '']) {
      await drive.input(target, text);
      await drive.waitUntil(async () => (await readInputText()) === text);
    }
  });
  test('long press invokes the native gesture handler once', async () => {
    const target = 'api.input.long-press';
    await openScene('long_press', target);
    const before = await readLongPressCount();
    await drive.longPress(target);
    await drive.waitUntil(async () => (await readLongPressCount()) > before);
    expect(await readLongPressCount()).toBe(before + 1);
  });
  for (const [scenario, targetName, direction, axis] of [
    ['vertical_scroll', "api.input.vertical-scroll", 'up', 'y'],
    ['horizontal_scroll', "api.input.horizontal-scroll", 'left', 'x'],
  ]) {
    test(`${scenario} moves native content in the requested direction`, async () => {
      const target = targetName;
      await openScene(scenario, target);
      const before = await readOffset(target, axis);
      await drive.scroll(target, direction);
      await drive.waitUntil(async () => (await readOffset(target, axis)) > before);
      expect(await readOffset(target, axis)).toBeGreaterThan(before);
    });
  }
});
