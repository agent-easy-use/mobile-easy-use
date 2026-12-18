import { sessionError } from './target.js';

// Frida caches devices per DeviceManager. The App and XCTest Runner use separate
// managers so the same UDID can have two control endpoints at once. Configure
// the endpoint before the first attach, then reuse that device for retries.
export async function getGadgetDevice(manager, target, port) {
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
