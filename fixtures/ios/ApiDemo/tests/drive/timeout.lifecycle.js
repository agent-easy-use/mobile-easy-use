import ObjC from 'frida-objc-bridge';
import { synthesize } from '../../../../../sdk/ios/drive/input/events.js';
import { prepareInputCommand } from '../../../../../sdk/ios/drive/input/input-target.js';
import { openScene, returnHome, readLongPressCount } from './helpers/input-scene.js';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
// Lifecycle orchestration unloads the SDK and closes the poisoned input backend between
// arm() and run(). This case therefore does not depend on suite ordering.
export function pid() { return Process.id; }
export async function arm() {
  await openScene('long_press', 'api.input.long-press');
  try {
    // Warm up the real input backend before starting the short deadline. The event lasts
    // longer than its deadline, so timeout occurs with native work still in flight.
    await drive.longPress('api.input.long-press');
    const before = await readLongPressCount();
    const { command } = await common.runOnMainThread(() => prepareInputCommand(
      'longPress', 'api.input.long-press', { duration: 2000 }));
    const timedOut = await synthesize(command, Date.now() + 300).catch(error => error.code);
    expect(timedOut).toBe('SYNTHESIS_UNCERTAIN');
    const retry = await synthesize(command, Date.now() + 10000).catch(error => error.code);
    expect(retry).toBe('SYNTHESIS_UNCERTAIN');
    await drive.waitUntil(async () => (await readLongPressCount()) === before + 1);
    const view = await element.findUiView('api.input.long-press');
    await drive.waitUntil(() => common.runOnMainThread(() => {
      const gestures = view.gestureRecognizers();
      for (let i = 0; i < Number(gestures.count()); i++) {
        if (Number(gestures.objectAtIndex_(i).state()) !== 0) return false;
      }
      return true;
    }));
    const afterCompletion = await synthesize(command, Date.now() + 10000).catch(error => error.code);
    expect(afterCompletion).toBe('SYNTHESIS_UNCERTAIN');
    expect(await readLongPressCount()).toBe(before + 1);
    return { armed: true, pid: Process.id };
  } finally { await returnHome(); }
}
describe('native input completion timeout', () => {
  beforeEach(async () => { await openScene('long_press', 'api.input.long-press'); });
  afterEach(returnHome);
  test('closing the uncertain input backend permits a fresh session to perform one native gesture', async () => {
    const before = await readLongPressCount();
    await drive.longPress('api.input.long-press');
    expect(await readLongPressCount()).toBe(before + 1);
  });
});
