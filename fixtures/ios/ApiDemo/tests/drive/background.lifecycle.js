import ObjC from 'frida-objc-bridge';
import { synthesize } from '../../../../../sdk/ios/drive/input/events.js';
import { prepareInputCommand } from '../../../../../sdk/ios/drive/input/input-target.js';
import { openScene, returnHome } from './helpers/input-scene.js';
const { describe, test, afterEach, expect, run } = Test.create();
export { run };
const count = () => common.runOnMainThread(() => JSON.parse(String(ObjC.classes.APIController.snapshotJSON())).counter);
export function pid() { return Process.id; }
export async function arm() {
  await openScene('click', 'api.input.click');
  await drive.click('api.input.click');
  const { command } = await common.runOnMainThread(() => prepareInputCommand('click', 'api.input.click'));
  const before = await count();
  const keptAlive = await common.runOnMainThread(() => Boolean(ObjC.classes.APISDKFixtureState.sharedState().beginBackgroundWork()));
  expect(keptAlive, 'Native background task keeps the fixture alive').toBe(true);
  // Move the real App to background after resolving the target. This
  // exercises the native state check, without replacing XCUIApplication.state.
  await common.runOnMainThread(() => ObjC.classes.UIApplication.sharedApplication().performSelector_(ObjC.selector('suspend')));
  await drive.waitUntil(() => common.runOnMainThread(
    () => Number(ObjC.classes.UIApplication.sharedApplication().applicationState()) === 2));
  const reply = await synthesize(command, Date.now() + 10000).catch(error => error.code);
  expect(reply).toBe('TARGET_NOT_FOREGROUND');
  expect(await count()).toBe(before);
  return { armed: true, pid: Process.id };
}
describe('input foreground lifecycle', () => {
  afterEach(async () => {
    await common.runOnMainThread(() => ObjC.classes.APISDKFixtureState.sharedState().endBackgroundWork());
    await returnHome();
  });
  test('foreground restoration and reconnect permit native input in the same App', async () => {
    await openScene('click', 'api.input.click');
    const before = await count();
    await drive.click('api.input.click');
    expect(await count()).toBe(before + 1);
  });
});
