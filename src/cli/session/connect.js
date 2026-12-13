import { connect } from '../../help/session.js';
import { connectParams } from '../../client/commands/session.js';
import { requestWithServer } from '../../client/lifecycle.js';
import { startProgress } from './progress.js';

export const options = {
  platform: { type: 'string' },
  device: { type: 'string' },
  app: { type: 'string' },
  endpoint: { type: 'string' },
  progress: { type: 'boolean' },
  'no-progress': { type: 'boolean' },
};

export const help = `Usage: meu session connect --platform <android|ios> --device <id> --app <id> --endpoint <IP:port>
                           [--progress | --no-progress]

${connect.summary}
  --device     ${connect.device}
               Find it with adb devices, xcrun simctl list devices, or xcrun devicectl list devices.
  --app        ${connect.app}
  --endpoint   ${connect.endpoint}

Android ApiDemo example (app running on emulator-5556):
  adb -s emulator-5556 forward --no-rebind tcp:28484 tcp:8484
  meu session connect --platform android --device emulator-5556 --app com.agenteasyuse.mobileeasyuse.apidemo --endpoint 127.0.0.1:28484

iOS Simulator (boot the simulator and replace both IDs):
  meu session connect --platform ios --device <simulator-udid> --app <bundle-id> --endpoint 127.0.0.1:8484
On a physical iOS device, forward the app port and the next port for the XCTest Runner.

Use result.sessionId with --session <id> when several sessions are ready.
${connect.result}
${connect.progress}`;
export const timeoutMs = 360000; // Allow App runtime loading and the first Runner build/start.

export function params(values) {
  const target = connectParams(values);
  const progress = !values['no-progress'] && (values.progress || values.platform === 'ios');
  return { ...target, ...(progress ? { progress: true } : {}) };
}

export async function connectSession(port, { progress, ...target }) {
  const display = progress ? startProgress() : null;
  try {
    return await requestWithServer(port, 'session.connect', target, timeoutMs, display?.update);
  } finally {
    display?.stop();
  }
}

export async function run(port, target) {
  const response = await connectSession(port, target);
  if (!response.ok) return response;
  const { state, busy, ...connection } = response.result;
  return { ...response, result: connection };
}
