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
    await drive.input(target, 'ApiDemo 123');
    await drive.waitUntil(async () => (await readInputText()) === 'ApiDemo 123');
    expect(await readInputText()).toBe('ApiDemo 123');
    await drive.wait(target, 'focused');
    expect(await inspect.ui.isFocused(target)).toBe(true);
    for (const text of ['猫猫', 'Tokyo 東京 😺', 'replacement', '', '']) {
      await drive.input(target, text);
      await drive.waitUntil(async () => (await readInputText()) === text);
      expect(await readInputText(), 'Native field after input').toBe(text);
    }
  });
  test('Unicode input reports an unsupported read-only field without editing it', async () => {
    const target = R.id.api_input_text;
    await openScene('text_input', target);
    const field = await element.findUiView(target);
    await common.runOnMainThread(() => {
      const editor = Java.cast(field, Java.use('android.widget.EditText'));
      editor.setKeyListener(null);
      editor.setFocusableInTouchMode(true);
      editor.requestFocus();
    });
    const error = await drive.input(target, '猫猫').catch(error => error);
    expect(error.code).toBe('UNSUPPORTED_INPUT');
    expect(await readInputText()).toBe('');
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
    const result = await drive.input(target, 'new').catch(error => error);
    expect(result instanceof Error).toBe(true);
    expect(result.code).toBe('INPUT_CLEAR_FAILED');
    expect(Date.now() - started).toBeGreaterThanOrEqual(2000);
    expect(await readInputText()).toBe('old');
  });
  test('long press invokes the native gesture handler once', async () => {
    const target = R.id.api_input_long_press;
    await openScene('long_press', target);
    const before = await readLongPressCount();
    await drive.longPress(target);
    await drive.waitUntil(async () => (await readLongPressCount()) > before);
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
      await drive.scroll(target, direction);
      await drive.waitUntil(async () => (await readOffset(target, axis)) > before);
      expect(await readOffset(target, axis)).toBeGreaterThan(before);
    });
  }
});
