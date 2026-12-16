import { inspectRuntime } from '../../../../../.meu/presets/android/runtime/index.js';
import { inspectPageState } from '../../../../../.meu/presets/android/page-state/index.js';
import { inspectElement } from '../../../../../.meu/presets/android/element/index.js';

export async function verifyPresets() {
  const runtime = inspectRuntime();
  const page = await inspectPageState();
  const element = await inspectElement('api_menu_ui');
  const missing = await inspectElement('api_presets_missing');
  let invalidRejected = false;
  try { await inspectElement(''); } catch { invalidRejected = true; }
  if (!page.homeVisible || !element?.attached || missing !== null || !invalidRejected) {
    throw new Error(`Presets verification failed: ${JSON.stringify({ page, element, missing, invalidRejected })}`);
  }
  return { ok: true, runtime, page, element, missing, invalidRejected };
}
