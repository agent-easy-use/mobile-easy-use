import Java from 'frida-java-bridge';
import { openScene, returnHome, readInputText, readLongPressCount, readOffset } from './helpers/input-scene.js';
const { describe, test, afterEach, expect, run } = Test.create();
export { run };
describe('drive input gestures', () => {
  afterEach(returnHome);
  test('text input focuses the field and reaches the native text control', async () => {
    const target = R.id.api_input_text;
    await openScene("text_input", target);
    expect(await readInputText()).toBe('');
    const result = await drive.input(target, 'ApiDemo 123');
    expect(result.ok, result.error?.message ?? 'input succeeds').toBe(true);
    const completed = await drive.waitUntil(async () => (await readInputText()) === 'ApiDemo 123');
    expect(completed.ok, 'Native text updated').toBe(true);
    expect(await readInputText()).toBe('ApiDemo 123');
    expect((await drive.wait(target, 'focused')).ok).toBe(true);
    expect(await inspect.ui.isFocused(target)).toBe(true);
    // Two touch events for every tap, plus four keyboard events when clearing.
    for (const [text, clearEvents] of [['replacement', 4], ['', 4], ['', 0]]) {
      const input = await drive.input(target, text);
      expect(input.ok, input.error?.message).toBe(true);
      expect(input.textLength).toBe(text.length);
      expect(input.injectedEvents).toBe(2 + clearEvents + 2 * text.length);
      await drive.waitUntil(async () => (await readInputText()) === text);
      expect(await readInputText(), 'Native field after input').toBe(text);
    }
  });
  test('replacement reports a clear failure when the field rejects deletion', async () => {
    const target = R.id.api_input_text;
    await openScene('text_input', target);
    const field = await element.findUiView(target);
    const blockDelete = Java.registerClass({
      name: 'com.agenteasyuse.mobileeasyuse.apidemo.tests.BlockDelete' + Date.now(),
      implements: [Java.use('android.text.InputFilter')],
      methods: {
        filter(_source, start, end, dest, from, to) {
          return start === end && from < to ? Java.use('java.lang.String').$new('old') : null;
        },
      },
    });
    await common.runOnMainThread(() => {
      const editor = Java.cast(field, Java.use('android.widget.EditText'));
      const editable = Java.use('android.widget.TextView$BufferType').EDITABLE.value;
      editor.setText(Java.use('java.lang.String').$new('old'), editable);
      editor.setFilters(Java.array('android.text.InputFilter', [blockDelete.$new()]));
    });
    const started = Date.now();
    const result = await drive.input(target, 'new');
    expect(result.ok, JSON.stringify({result, actual: await readInputText()})).toBe(false);
    expect(result.error.code).toBe('INPUT_CLEAR_FAILED');
    expect(Date.now() - started).toBeGreaterThanOrEqual(2000);
    expect(await readInputText()).toBe('old');
  });
  test('long press invokes the native gesture handler once', async () => {
    const target = R.id.api_input_long_press;
    await openScene('long_press', target);
    const before = await readLongPressCount();
    const result = await drive.longPress(target);
    expect(result.ok, result.error?.message ?? 'long press succeeds').toBe(true);
    const completed = await drive.waitUntil(async () => (await readLongPressCount()) > before);
    expect(completed.ok, 'Native long press completed').toBe(true);
    expect(await readLongPressCount()).toBe(before + 1);
  });
  for (const [scenario, targetName, direction, axis] of [
    ['vertical_scroll', "api_input_vertical_scroll", 'up', 'y'],
    ['horizontal_scroll', "api_input_horizontal_scroll", 'left', 'x'],
  ]) {
    test(`${scenario} moves native content in the requested direction`, async () => {
      const target = R.id[targetName];
      await openScene(scenario, target);
      const before = await readOffset(target, axis);
      const result = await drive.scroll(target, direction);
      expect(result.ok, result.error?.message ?? 'scroll succeeds').toBe(true);
      const moved = await drive.waitUntil(async () => (await readOffset(target, axis)) > before);
      expect(moved.ok, 'Native content moved').toBe(true);
      expect(await readOffset(target, axis)).toBeGreaterThan(before);
    });
  }
});
