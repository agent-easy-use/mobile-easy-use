import { sessionError } from './target.js';

export async function getGadgetDevice(manager, target) {
  const port = 8484;
  // The iOS simulator shares the Mac's network and has no Frida device ID.
  if (target.simulator) return manager.addRemoteDevice('127.0.0.1:' + port);

  let device;
  try {
    device = await manager.getDeviceById(target.deviceId, 5000);
  } catch (error) {
    throw sessionError('DEVICE_UNAVAILABLE', 'Frida cannot reach ' + target.deviceId + ': ' + error.message, { cause: error });
  }
  device.overrideOption('control-endpoint', 'tcp:' + port);
  return device;
}
