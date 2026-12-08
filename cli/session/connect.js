import { isIP } from 'node:net';
import { requestWithServer } from '../server/lifecycle.js';
import { startProgress } from './progress.js';

export const options = {
  platform: { type: 'string' }, device: { type: 'string' },
  app: { type: 'string' }, endpoint: { type: 'string' },
  progress: { type: 'boolean' }, 'no-progress': { type: 'boolean' },
};

export const help = 'Usage: meu session connect --platform <android|ios> --device <id> --app <id> --endpoint <IP:port> [--progress | --no-progress]\n  Connection progress goes to stderr (default: on for iOS, off for Android).';
export const timeoutMs = 360000; // Allow App runtime loading and the first Runner build/start.

export function params(values) {
  if (!['android', 'ios'].includes(values.platform)) throw new Error('--platform must be android or ios');
  for (const name of ['device', 'app']) {
    if (!values[name]?.trim()) throw new Error(`--${name} is required`);
  }
  const match = /^(?:\[([^\]]+)\]|([^:]+)):(\d+)$/.exec(values.endpoint ?? '');
  const host = match?.[1] ?? match?.[2];
  const port = Number(match?.[3]);
  if (!host || !isIP(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--endpoint must be IP:port, or [IPv6]:port');
  }
  const showProgress = !values['no-progress'] && (values.progress || values.platform === 'ios');
  return {
    platform: values.platform, deviceId: values.device, appId: values.app, endpoint: { host, port },
    ...(showProgress ? { progress: true } : {}),
  };
}

export async function run(port, { progress, ...target }) {
  const display = progress ? startProgress() : null;
  try {
    const response = await requestWithServer(port, 'session.connect', target, timeoutMs, display?.update);
    if (!response.ok) return response;
    const { state, busy, ...connection } = response.result;
    return { ...response, result: connection };
  } finally {
    display?.stop();
  }
}
