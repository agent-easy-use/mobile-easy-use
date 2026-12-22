import ObjC from 'frida-objc-bridge';
import { synthesize } from '../../../../../sdk/ios/drive/input/events.js';
import { prepareInputCommand } from '../../../../../sdk/ios/drive/input/input-target.js';
import { openScene, returnHome } from './helpers/input-scene.js';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
const count = () => common.runOnMainThread(() => JSON.parse(String(ObjC.classes.APIController.snapshotJSON())).counter);
describe('native input validation', () => {
  beforeEach(async () => { await openScene('click', 'api.input.click'); });
  afterEach(returnHome);
  for (const invalid of ['expired', 'orientation']) {
    test(`${invalid} command cannot click and a fresh command still succeeds`, async () => {
      // Simulate a deadline or orientation change after target resolution.
      const { command } = await common.runOnMainThread(() => prepareInputCommand('click', 'api.input.click'));
      const expiresAt = Date.now() + (invalid === 'expired' ? -1 : 29000);
      if (invalid === 'orientation') command.orientation = command.orientation === 1 ? 3 : 1;
      const before = await count();
      const reply = await synthesize(command, expiresAt).catch(error => error.code);
      expect(reply).toBe(invalid === 'expired' ? 'INPUT_TIMEOUT' : 'INVALID_COORDINATES');
      expect(await count()).toBe(before);
      await drive.click('api.input.click');
      expect(await count()).toBe(before + 1);
    });
  }
});
