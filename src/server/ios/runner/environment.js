import { execFile as execFileCallback } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
export const meuHome = () => process.env.MEU_HOME || join(homedir(), '.meu');

// Simulator ports are reachable directly. Physical-device forwarding remains caller-owned.
export async function prepare(target) {
  const { host } = target.endpoint;
  const port = target.endpoint.port + 1;
  if (port > 65535) throw new Error('App endpoint port must be below 65535 to leave a port for Runner');
  const address = `${host.includes(':') ? `[${host}]` : host}:${port}`;
  const { stdout } = await execFile('xcrun', ['simctl', 'list', 'devices', 'booted', '-j']);
  const simulator = Object.values(JSON.parse(stdout).devices).flat().find(device => device.udid === target.deviceId);
  if (simulator) {
    return { address, destination: { physical: false, destinationId: simulator.udid }, args: ['--simulator', simulator.udid, '--port', String(port)] };
  }
  const directory = await mkdtemp(join(tmpdir(), 'meu-runner-device-'));
  let udid;
  try {
    const output = join(directory, 'device.json');
    await execFile('xcrun', ['devicectl', 'device', 'info', 'details', '--device', target.deviceId,
      '--timeout', '10', '--json-output', output]);
    udid = JSON.parse(await readFile(output, 'utf8')).result.hardwareProperties.udid;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  const key = createHash('sha256').update(udid).digest('hex');
  const path = join(meuHome(), 'ios/signing/devices', `${key}.json`);
  const signing = JSON.parse(await readFile(path, 'utf8').catch(error => {
    throw new Error(`Runner signing configuration unavailable at ${path}; complete iOS Runner signing setup first`, { cause: error });
  }));
  return {
    address,
    runnerId: signing.bundleId + '.xctrunner',
    destination: { physical: true, destinationId: udid },
    args: ['--device', udid, '--team', signing.teamId, '--bundle-id', signing.bundleId, '--port', '8485'],
  };
}
