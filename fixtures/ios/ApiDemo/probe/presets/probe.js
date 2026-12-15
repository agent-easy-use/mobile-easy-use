import { inspectRuntime } from '../../../../../.meu/presets/ios/runtime/index.js';
import { inspectPageState } from '../../../../../.meu/presets/ios/page-state/index.js';
import { inspectElement } from '../../../../../.meu/presets/ios/element/index.js';

export async function verifyPresets() {
  const runtime = inspectRuntime();
  const page = await inspectPageState();
  const element = await inspectElement('api.menu.ui');
  const missing = await inspectElement('api.presets.missing');
  let invalidRejected = false;
  try { await inspectElement(''); } catch { invalidRejected = true; }
  if (!page.homeAttached || !element?.attached || missing !== null || !invalidRejected) {
    throw new Error(`Presets verification failed: ${JSON.stringify({ page, element, missing, invalidRejected })}`);
  }
  return { ok: true, runtime, page, element, missing, invalidRejected };
}
