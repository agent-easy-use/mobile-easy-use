import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const meuHome = () => process.env.MEU_HOME || join(homedir(), '.meu');

export async function prepare({ deviceId: udid, simulator }) {
  if (simulator) {
    return {
      destination: { physical: false, destinationId: udid },
      args: ['--simulator', udid, '--port', '8485'],
    };
  }
  const key = createHash('sha256').update(udid).digest('hex');
  const path = join(meuHome(), 'ios/signing/devices', `${key}.json`);
  const signing = JSON.parse(await readFile(path, 'utf8').catch(error => {
    throw new Error(`Runner signing configuration unavailable at ${path}; complete iOS Runner signing setup first`, { cause: error });
  }));
  return {
    runnerId: signing.bundleId + '.xctrunner',
    destination: { physical: true, destinationId: udid },
    args: ['--device', udid, '--team', signing.teamId, '--bundle-id', signing.bundleId, '--port', '8485'],
  };
}
