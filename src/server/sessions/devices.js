import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { adbPath } from '../android/app.js';
import { sessionError } from './target.js';

const exec = promisify(execFile);
const options = { timeout: 15000, maxBuffer: 8 * 1024 * 1024 };

/**
 * Parse the output of `adb devices -l` into one record per ADB serial.
 * Keep offline and unauthorized entries so selectDevice can explain why
 * no device is available. Only entries in the `device` state qualify.
 * USB and Wi-Fi connections to the same phone can have different serials
 * and count as separate choices.
 *
 * @param {string} stdout Raw ADB output, including the header.
 * @returns {Array<{id: string, state: string, available: boolean, name?: string}>} The optional name comes from the model field.
 */
export function androidDevices(stdout) {
  return stdout.split(/\r?\n/).flatMap(line => {
    const [id, state, ...details] = line.trim().split(/\s+/);
    if (!state || line.startsWith('List of devices') || id === '*') return [];
    const name = details.find(field => field.startsWith('model:'))?.slice(6);
    return [{ id, name, state, available: state === 'device' }];
  });
}

/**
 * Normalize a single entry from `devicectl list devices`. Xcode exposes
 * hardware and connection details either under properties or in separate
 * top-level fields. Both formats use the hardware UDID as the device ID
 * in the session key.
 *
 * A connected device is eligible unless Xcode explicitly marks it unpaired.
 * Keep the simulator flag so iosDevices can exclude simulated entries.
 * @returns {object|null} A device record, or null for a different platform or a missing UDID.
 */
function iosDevice(device) {
  const hardware = device.properties?.hardware ?? device.hardwareProperties;
  const connection = device.properties?.connection ?? device.connectionProperties;
  if (hardware?.platform !== 'iOS' || !hardware.udid) return null;
  const state = connection?.state ?? connection?.tunnelState ?? 'unavailable';
  return {
    id: hardware.udid, name: device.properties?.state?.name ?? device.deviceProperties?.name,
    simulator: hardware.reality === 'simulated',
    state, available: state === 'connected' && connection.pairingState !== 'unpaired',
  };
}

/**
 * Flatten the devices dictionary from `simctl list devices -j`.
 * The keys are runtime identifiers and can include watchOS and tvOS.
 * Keep all iOS entries regardless of boot state so an explicit UDID can
 * still be recognized as a simulator when it is shut down.
 */
function iosSimulators(simulators) {
  return Object.entries(simulators).flatMap(([runtime, entries]) =>
    runtime.includes('.iOS-') ? entries : []);
}

/**
 * Build the candidate list for automatic iOS selection. Some Xcode versions
 * also report simulators in devicectl. Use simctl as the sole source of
 * simulators so each booted simulator contributes only one candidate.
 *
 * @param {object[]} devices Entries from devicectl's result.devices array.
 * @param {object} simulators The devices dictionary from simctl.
 * @returns {object[]} Physical devices with their connection states and booted, available iOS simulators.
 */
export function iosDevices(devices, simulators) {
  const result = devices.map(iosDevice).filter(device => device && !device.simulator);
  for (const sim of iosSimulators(simulators)) {
    if (sim.state === 'Booted' && sim.isAvailable !== false) {
      result.push({ id: sim.udid, name: sim.name, simulator: true, available: true });
    }
  }
  return result;
}

/**
 * Read the result object from `devicectl list devices`. A file works
 * with Xcode versions that cannot write JSON to standard output.
 * Each call owns its temporary directory so concurrent connections can
 * query devices independently. Cleanup also runs if the command or JSON
 * parsing fails.
 */
async function listIOSDevices(run) {
  const dir = await mkdtemp(join(tmpdir(), 'meu-devices-'));
  try {
    const file = join(dir, 'devices.json');
    await run('xcrun', ['devicectl', 'list', 'devices', '--json-output', file], options);
    return JSON.parse(await readFile(file, 'utf8')).result;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Select the single available device when the caller omitted deviceId.
 * The caller supplies records for one platform. Physical devices and
 * simulators have equal priority, regardless of their order in the list.
 *
 * @returns {object} The original record, including any platform-specific fields.
 * @throws {Error} DEVICE_UNAVAILABLE includes the observed states when no device qualifies.
 * @throws {Error} MULTIPLE_DEVICES exposes the eligible IDs and names in error.devices
 * so the caller can retry with an explicit deviceId.
 */
export function selectDevice(devices, platform) {
  const label = platform === 'android' ? 'Android' : 'iOS';
  const available = devices.filter(d => d.available);
  const describe = d => d.name ? d.id + ' (' + d.name + ')' : d.id;
  if (!available.length) {
    const states = devices.map(d => describe(d) + ': ' + d.state).join(', ');
    throw sessionError('DEVICE_UNAVAILABLE', ('No available ' + label + ' device. ' + states).trim());
  }
  if (available.length > 1) {
    const error = sessionError('MULTIPLE_DEVICES', 'Multiple ' + label + ' devices are available.');
    error.devices = available.map(({ id, name }) => ({ id, name }));
    throw error;
  }
  return available[0];
}

/**
 * Determine which iOS connection path to use before the session reserves
 * ports or starts the App and XCTest Runner.
 *
 * With a UDID, query only simctl. Reject a matching simulator if it is
 * shut down or unavailable. A successful query with no exact match sends
 * the UDID to the physical device connection path, which checks reachability.
 * A failed query propagates to resolveDevice.
 *
 * Without a UDID, combine booted simulators and physical devices before
 * selecting a target. Both queries must succeed to establish uniqueness.
 */
async function resolveIOS(deviceId, run) {
  const { stdout } = await run('xcrun', ['simctl', 'list', 'devices', deviceId ?? 'booted', '-j'], options);
  const simulators = JSON.parse(stdout).devices;
  if (deviceId !== undefined) {
    // simctl uses a substring filter, so a partial UDID can match multiple entries.
    const sim = iosSimulators(simulators).find(entry => entry.udid === deviceId);
    if (sim && (sim.state !== 'Booted' || sim.isAvailable === false)) {
      throw sessionError('DEVICE_UNAVAILABLE', 'iOS simulator ' + deviceId + ' is ' + sim.state);
    }
    return { id: deviceId, simulator: Boolean(sim) };
  }
  const { devices } = await listIOSDevices(run);
  return selectDevice(iosDevices(devices, simulators), 'ios');
}

/**
 * Use an explicit ADB serial directly. Frida and the App startup commands
 * check reachability when the session opens, so this path runs no ADB
 * commands. Without a serial, query ADB once for all devices, including
 * emulators and wireless connections.
 */
async function resolveAndroid(deviceId, run) {
  if (deviceId !== undefined) return { id: deviceId };
  const { stdout } = await run(adbPath(), ['devices', '-l'], options);
  return selectDevice(androidDevices(stdout), 'android');
}

/**
 * Resolve a validated session target before opening a new connection.
 * When deviceId is omitted, the session manager calls this even if a session
 * already exists, since the set of available devices may have changed.
 *
 * @param {{platform: 'android'|'ios', deviceId?: string}} target Platform and optional ADB serial or iOS UDID.
 * @param {Function} [run] Command executor. Tests can supply a substitute for adb and xcrun.
 * @returns {Promise<{id: string, simulator?: boolean}>} Device ID and the iOS simulator flag.
 * @throws {Error} Preserves selection errors and their candidate lists. Command and
 * parsing failures become DEVICE_UNAVAILABLE with the original error as cause.
 */
export async function resolveDevice({ platform, deviceId }, run = exec) {
  try {
    return platform === 'android' ? await resolveAndroid(deviceId, run) : await resolveIOS(deviceId, run);
  } catch (error) {
    if (error.code === 'DEVICE_UNAVAILABLE' || error.code === 'MULTIPLE_DEVICES') throw error;
    const target = deviceId ? platform + ' device ' + deviceId : platform + ' devices';
    throw sessionError('DEVICE_UNAVAILABLE', 'Cannot query ' + target + ': ' + error.message, { cause: error });
  }
}
