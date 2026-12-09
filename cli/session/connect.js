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

export const help =
  'Usage: meu session connect --platform <android|ios> --device <id> --app <id> --endpoint <IP:port> [--progress | --no-progress]\n  Connection progress goes to stderr (default: on for iOS, off for Android).';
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
