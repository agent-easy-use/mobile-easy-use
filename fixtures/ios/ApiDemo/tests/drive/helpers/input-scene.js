import ObjC from 'frida-objc-bridge';
const { runOnMainThread } = common;
// Synchronous native lookup for scene setup/readback inside main-thread callbacks.
import { findUiView } from '../../../../../../sdk/ios/element/query.js';
const TOUCH_UP_INSIDE = 64;
export async function returnHome() {
  await runOnMainThread(() => {
    if (!findUiView('api.menu.input')) ObjC.classes.APIController.returnToMain();
  });
  await drive.wait('api.menu.input', 'visible');
}
export async function openScene(scenario, target) {
  // A connection can be ready before UIKit finishes launching or resuming.
  // Set up the scene only after activation. Drive itself rejects inactive input.
  await drive.waitUntil(() => runOnMainThread(
    () => Number(ObjC.classes.UIApplication.sharedApplication().applicationState()) === 0));
  await returnHome();
  // Native control actions navigate without testing drive.click during setup.
  await runOnMainThread(() => findUiView('api.menu.input').sendActionsForControlEvents_(TOUCH_UP_INSIDE));
  const menu = `api.input.scenario.${scenario}`;
  await drive.wait(menu, 'exists');
  await runOnMainThread(() => findUiView(menu).sendActionsForControlEvents_(TOUCH_UP_INSIDE));
  await drive.wait(target, 'visible');
}
export function readInputText() {
  return runOnMainThread(() => String(findUiView('api.input.text').text()));
}
export function readLongPressCount() {
  return runOnMainThread(() => Number(ObjC.classes.APISDKFixtureState.sharedState().activationCount()));
}
export function readOffset(target, axis) {
  return runOnMainThread(() => {
    const offset = findUiView(target).contentOffset();
    return offset[axis === 'x' ? 0 : 1];
  });
}
