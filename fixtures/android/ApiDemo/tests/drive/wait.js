const { runOnMainThread } = common;
// Synchronous native lookup for scene setup/readback inside main-thread callbacks.
import { findUiView } from '../../../../../sdk/android/element/query.js';
import { openScene, returnHome } from './helpers/input-scene.js';
const { describe, test, beforeEach, afterEach, expect, run } = Test.create();
export { run };
describe('drive.wait', () => {
  beforeEach(() => openScene('click', R.id.api_input_click));
  afterEach(returnHome);
  test('wait observes an asynchronous native state change', async () => {
    const target = R.id.api_input_click;
    await runOnMainThread(() => findUiView(target).setEnabled(false));
    let change;
    const timer = setTimeout(() => {
      change = runOnMainThread(() => findUiView(target).setEnabled(true));
    }, 100);
    try {
      expect(await drive.wait(target, 'enabled', { timeoutMs: 2000, intervalMs: 20 })).toBe(undefined);
    } finally {
      clearTimeout(timer);
      if (change) await change;
    }
  });
  test('missing target times out and a later valid wait still succeeds', async () => {
    const result = await drive.wait(["tag::p0.missing"], 'exists', { timeoutMs: 120, intervalMs: 20 }).catch(error => error);
    expect(result instanceof Error).toBe(true);
    expect(result.code).toBe('TIMEOUT');
    await drive.wait(R.id.api_input_click, 'visible');
  });
  test('waitUntil preserves the last predicate error on timeout', async () => {
    const failure = await drive.waitUntil(() => {
      throw new Error('unavailable');
    }, { timeoutMs: 100, intervalMs: 20 }).catch(error => error);
    expect(failure.code).toBe('TIMEOUT');
    expect(failure.lastCheckError).toContain('unavailable');
  });
  test('waitUntil awaits asynchronous predicates and reports timeout', async () => {
    let attempts = 0;
    await drive.waitUntil(async () => {
      await runOnMainThread(() => findUiView(R.id.api_input_click));
      attempts += 1;
      return attempts === 3;
    }, { timeoutMs: 2000, intervalMs: 20 });
    expect(attempts).toBe(3);
    const timeout = await drive.waitUntil(() => false, { timeoutMs: 100, intervalMs: 20 }).catch(error => error);
    expect(timeout instanceof Error).toBe(true);
    expect(timeout.code).toBe('TIMEOUT');
  });
});
