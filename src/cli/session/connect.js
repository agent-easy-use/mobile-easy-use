import { deviceChecks, deviceSetupHint, guideDeviceError } from '../../help/device.js';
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
${connect.selection}

  --device     ${connect.device}
  --app        ${connect.app}

Before connecting, check that your device is listed in the expected state.

${deviceChecks}

${deviceSetupHint.cli}

Examples:
  meu session connect --platform android --app com.example.demo
  meu session connect --platform ios --device <udid> --app <bundle-id>

${connect.result}`;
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
