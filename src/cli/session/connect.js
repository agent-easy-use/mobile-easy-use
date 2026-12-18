import { deviceHint, guideDeviceError } from '../../help/device.js';
import { connect } from '../../help/session.js';
import { connectParams } from '../../client/commands/session.js';
import { startProgress } from './progress.js';

export const options = {
  platform: { type: 'string' },
  device: { type: 'string' },
  app: { type: 'string' },
  progress: { type: 'boolean' },
  'no-progress': { type: 'boolean' },
};

export const help = `Usage: meu session connect --platform <android|ios> --app <id> [--device <id>]
                           [--progress | --no-progress]

${connect.summary}
  --device     ${connect.device}
  --app        ${connect.app}

Find a device:
  Android         adb devices -l
  iOS Simulator   xcrun simctl list devices booted
  iOS device      xcrun devicectl list devices

${deviceHint.cli}

Examples:
  meu session connect --platform android --app com.example.demo
  meu session connect --platform ios --device <udid> --app <bundle-id>

Use sessionId with --session <id> when several sessions are ready.
${connect.result}
${connect.progress}`;
export const timeoutMs = 360000; // Allow App runtime loading and the first Runner build/start.

export function params(values) {
  const target = connectParams(values);
  const progress = !values['no-progress'] && (values.progress || values.platform === 'ios');
  return { ...target, ...(progress ? { progress: true } : {}) };
}

export async function connectSession(client, { progress, ...target }) {
  const display = progress ? startProgress() : null;
  try {
    const response = await client.requestWithServer('session.connect', target, timeoutMs, display?.update);
    return guideDeviceError(response, 'cli');
  } finally {
    display?.stop();
  }
}

export { connectSession as run };

export function output({ sessionId, reused }) {
  return { sessionId, reused };
}
