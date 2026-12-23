import { synthesize } from '../../../../../sdk/ios/drive/input/events.js';
import { prepareInputCommand } from '../../../../../sdk/ios/drive/input/input-target.js';
import { openScene, returnHome, readLongPressCount } from './helpers/input-scene.js';

const { describe, test, afterEach, expect, run } = Test.create();
export { run };
export function pid() { return Process.id; }

export async function arm() {
  await openScene('long_press', 'api.input.long-press');
  await drive.longPress('api.input.long-press');
  const { command } = await common.runOnMainThread(() => prepareInputCommand(
    'longPress', 'api.input.long-press', { duration: 3000 }));
  const code = await synthesize(command, Date.now() + 300).catch(error => error.code);
  expect(code).toBe('SYNTHESIS_UNCERTAIN');
  // Return immediately so the harness requests SDK unload before native completion.
  return { armed: true, pid: Process.id };
}

describe('SDK unload during native input', () => {
  afterEach(returnHome);
  test('the same process accepts another gesture after reconnect', async () => {
    const before = await readLongPressCount();
    await drive.longPress('api.input.long-press');
    expect(await readLongPressCount()).toBe(before + 1);
  });
});
