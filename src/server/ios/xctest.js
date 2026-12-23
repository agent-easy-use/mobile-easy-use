import { execFile as exec, spawn } from 'node:child_process';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { build } from 'plist';
import { log } from '../log.js';
import { loadIOSRuntime } from './loader/index.js';
import { sessionError } from '../sessions/target.js';

const execFile = promisify(exec);
const hosts = new Map();
const bundle = '__TESTHOST__/PlugIns/MEUTestHost.xctest';

export function testPlan({ appId, simulator }) {
  const developer = '__PLATFORMS__/iPhoneSimulator.platform/Developer';
  return {
    __xctestrun_metadata__: { FormatVersion: 1 },
    MEUTestHost: {
      BlueprintName: 'MEUTestHost', ProductModuleName: 'MEUTestHost',
      IsAppHostedTestBundle: true, IsUITestBundle: true, UseUITargetAppProvidedByTests: true,
      TestHostBundleIdentifier: appId,
      ...(simulator ? {
        TestHostPath: '__TESTROOT__/Host.app', TestBundlePath: bundle,
      } : {
        UseDestinationArtifacts: true, TestBundleDestinationRelativePath: bundle,
        UITargetAppBundleIdentifier: appId,
      }),
      TestingEnvironmentVariables: {
        XCInjectBundleInto: 'unused',
        DYLD_INSERT_LIBRARIES: (simulator ? developer : '/System/Developer') + '/usr/lib/libXCTestBundleInject.dylib',
        ...(simulator && {
          DYLD_FRAMEWORK_PATH: developer + '/Library/Frameworks',
          DYLD_LIBRARY_PATH: developer + '/usr/lib',
        }),
      },
    },
  };
}

// XCTest owns the App lifetime. Closing a session detaches Frida and leaves the App running.
// Simulators share the Mac's runtime socket, so only one simulator host can live.
export async function startHost(target) {
  const { deviceId, simulator, appId } = target;
  const key = simulator ? 'simulator' : deviceId;
  const previous = hosts.get(key);
  if (previous) {
    // A failed device command is not evidence that the host died.
    if (previous.target.key === target.key && await activate(previous)) return previous;
    await previous.stop();
  }

  const dir = await mkdtemp(join(tmpdir(), 'meu-xctest-'));
  let host;
  try {
    if (simulator) {
      // Xcode rejects UseDestinationArtifacts on simulators. Stage a snapshot
      // because installation can replace the original simulator container.
      const { stdout } = await execFile('xcrun', ['simctl', 'get_app_container', deviceId, appId, 'app']);
      const app = stdout.trim();
      await access(join(app, 'PlugIns/MEUTestHost.xctest/MEUTestHost'));
      await execFile('ditto', [app, join(dir, 'Host.app')]);
    }
    const spec = join(dir, 'MEU.xctestrun');
    await writeFile(spec, build(testPlan(target)));
    host = launch(target, spec, dir);
    hosts.set(key, host);
    host.exited.then(() => {
      if (hosts.get(key) === host) hosts.delete(key);
    });
    host.pid = await host.ready;
    await loadIOSRuntime(target, host.pid);
    if (!(await activate(host))) throw new Error('XCTest host PID changed during activation');
    if (host.child.exitCode !== null || host.child.signalCode !== null) throw new Error('XCTest exited during startup');
    return host;
  } catch (error) {
    if (host) await host.stop();
    else await rm(dir, { recursive: true, force: true });
    if (error.code === 'RUNTIME_LOAD_FAILED') throw error;
    if (!simulator && /timed out while enabling automation mode/i.test(error.message)) {
      throw sessionError('XCTEST_START_FAILED',
        'XCTest timed out while enabling automation mode. Unlock the device and approve any UI automation prompt. ' +
        'We recommend turning on “Enable UI Automation” in Settings > Developer. Then retry the connection.', { cause: error });
    }
    const hint = /automation mode|locked/i.test(error.message)
      ? 'Unlock the device and check its availability with "meu help device".'
      : 'Install the integrated app with MEUTestHost.xctest. Run "meu integrate --help" for instructions.';
    throw sessionError('XCTEST_START_FAILED', `Could not start XCTest in ${appId}: ${error.message}\n${hint}`, { cause: error });
  }
}

async function activate({ target: { simulator, deviceId, appId }, pid }) {
  const args = simulator ? ['simctl', 'launch', deviceId, appId]
    : ['devicectl', 'device', 'process', 'launch', '--activate', '--device', deviceId,
      '--quiet', '--json-output', '-', appId];
  const { stdout } = await execFile('xcrun', args, { timeout: 30000 });
  const active = simulator ? Number(stdout.trim().split(':').pop()) : JSON.parse(stdout).result.process.processIdentifier;
  return active === pid;
}

function launch(target, spec, dir) {
  const platform = target.simulator ? 'iOS Simulator' : 'iOS';
  const child = spawn('xcodebuild', ['test-without-building', '-xctestrun', spec,
    '-derivedDataPath', join(dir, 'DerivedData'),
    '-destination', `platform=${platform},id=${target.deviceId}`,
    '-parallel-testing-enabled', 'NO', '-test-timeouts-enabled', 'NO'],
  { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
  // A forced server exit can interrupt graceful shutdown during LLDB attach.
  const terminate = () => child.kill('SIGTERM');
  process.once('exit', terminate);
  const exited = new Promise(resolve => child.once('close', () => {
    process.off('exit', terminate);
    resolve();
  }));
  const ready = new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => fail('Timed out waiting for MEUTestHost'), 120000);
    function fail(message) {
      clearTimeout(timer);
      reject(new Error(message + '\n' + output.slice(-1500)));
    }
    function collect(chunk) {
      output = (output + chunk).slice(-8192);
      const match = /MEU_XCTEST_READY pid=(\d+)\s/.exec(output);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
        child.stdout.off('data', collect);
        child.stderr.off('data', collect);
      }
    }
    child.once('error', error => fail(error.message));
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    exited.then(() => fail('xcodebuild exited before XCTest was ready'));
  });
  const cleaned = exited.then(() => rm(dir, { recursive: true, force: true }))
    .catch(error => log('xctest', 'Could not remove test artifacts: ' + error.message));
  async function stop() {
    if (child.exitCode !== null || child.signalCode !== null) return cleaned;
    terminate();
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
    try { await cleaned; } finally { clearTimeout(timer); }
  }
  return { target, child, ready, exited, stop };
}

export async function stopHosts() {
  await Promise.all([...hosts.values()].map(host => host.stop()));
}
