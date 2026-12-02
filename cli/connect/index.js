import { isIP } from 'node:net';

export const options = {
  platform: { type: 'string' }, device: { type: 'string' },
  app: { type: 'string' }, endpoint: { type: 'string' },
};

export const help = 'Usage: meu connect --platform <android|ios> --device <id> --app <id> --endpoint <IP:port>';
export const timeoutMs = 360000; // Allow App runtime loading followed by the first Runner build/start.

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
  return { platform: values.platform, deviceId: values.device, appId: values.app, endpoint: { host, port } };
}
