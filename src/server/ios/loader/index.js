import { execFile as execFileCallback } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { sessionError } from '../../sessions/target.js';
import { log } from '../../log.js';

const execFile = promisify(execFileCallback);
const directory = fileURLToPath(new URL('.', import.meta.url));
const timeoutSeconds = 90;

// XCTest owns the App. Only load into its verified process and release LLDB before Frida attaches.
export async function loadIOSRuntime(target, pid) {
  const context = `device=${target.deviceId} app=${target.appId} pid=${pid}`;
  log('loader', `loading ${context}`);
  try {
    await verifyHostProcess(target, pid);
    const result = await runLLDB(target, pid);
    validateLoadResult(result, pid);
    log('loader', `${result.loadState} ${context}; LLDB detached`);
  } catch (error) {
    const detail = [error.stderr, error.stdout].filter(value => value?.trim()).join('\n') || error.message;
    log('loader', `failed ${context}\n${detail}`);
    const reason = error.signal ? `Loader process terminated by ${error.signal}`
      : detail.match(/NSLocalizedFailureReason = (.+)/)?.[1] ?? detail.trim().split(/\r?\n/, 1)[0];
    const summary = reason.length > 500 ? `${reason.slice(0, 500)}…` : reason;
    // LLDB can print startup logs before the actual image loading error.
    const imageFailure = detail.includes('MobileEasyUse simulator image is missing:')
      || detail.includes('MobileEasyUse images are in an inconsistent state')
      || /(?:direct|continued) dlopen (?:failed|returned a null|did not return)/.test(detail);
    const message = `iOS runtime load failed: ${summary}\nSee server logs for full loader output.`;
    throw sessionError('RUNTIME_LOAD_FAILED', imageFailure ? `${message}\nRun "meu integrate --help" for app integration instructions.` : message, { cause: error });
  }
}

async function verifyHostProcess({ simulator, deviceId, appId }, pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('Invalid XCTest host PID');
  const mismatch = new Error(`XCTest host ${pid} is no longer running in ${appId}`);
  if (simulator) {
    const { stdout } = await execFile('xcrun', ['simctl', 'get_app_container', deviceId, appId, 'app']);
    const app = stdout.trim();
    const name = await execFile('plutil', ['-extract', 'CFBundleExecutable', 'raw', join(app, 'Info.plist')]);
    for (const library of ['MobileEasyUse.dylib', 'MobileEasyUseRuntime.dylib']) {
      const path = join(app, 'Frameworks', library);
      const file = await stat(path).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (!file?.isFile()) throw new Error(`MobileEasyUse simulator image is missing: ${path}`);
    }
    // ps exits with status 1 when the host disappears between XCTest readiness and attach.
    const executable = await execFile('ps', ['-p', String(pid), '-o', 'comm=']).catch(error => {
      if (error.code === 1) throw mismatch;
      throw error;
    });
    if (executable.stdout.trim() !== join(app, name.stdout.trim())) throw mismatch;
    return;
  }

  async function deviceInfo(kind, ...args) {
    const { stdout } = await execFile('xcrun', ['devicectl', 'device', 'info', kind, '--device', deviceId,
      '--quiet', '--json-output', '-', '--timeout', String(timeoutSeconds), ...args]);
    return JSON.parse(stdout).result;
  }

  // A matching bundle prefix alone would also admit processes in PlugIns/*.appex.
  const [{ apps }, { runningProcesses }] = await Promise.all([
    deviceInfo('apps', '--bundle-id', appId),
    deviceInfo('processes', '--filter', `processIdentifier == ${pid}`),
  ]);
  if (apps?.length !== 1 || !apps[0].url) throw mismatch;
  const root = apps[0].url.replace(/\/?$/, '/');
  const executable = runningProcesses?.find(item => item.processIdentifier === pid)?.executable;
  if (!executable?.startsWith(root)) throw mismatch;
  const relative = executable.slice(root.length);
  if (!relative || relative.includes('/')) throw mismatch;
}

async function runLLDB({ simulator, deviceId }, pid) {
  const { stdout: pythonPath } = await execFile('xcrun', ['lldb', '-P']);
  const attach = simulator
    ? [`process attach --pid ${pid}`]
    : ['device list', `device select ${JSON.stringify(deviceId)}`, `device process attach -p ${pid}`];
  // Keep symtab enabled during attach so LLDB can establish dyld module tracking.
  const commands = [
    'settings set target.preload-symbols false',
    'settings set symbols.enable-external-lookup false',
    'settings set symbols.load-on-demand true',
    'settings set target.memory-module-load-level minimal',
    'settings set target.experimental.swift-tasks-plugin-enabled false',
    'plugin disable symbol-file.dwarf-debugmap',
    // Avoid racing LLDB's DeviceSupport path cache on device attach (llvm/llvm-project#234132).
    // This is independent of target.preload-symbols. Leave simulator loads unchanged.
    ...(simulator ? [] : ['settings set target.parallel-module-load false']),
    ...attach,
    `command script import ${JSON.stringify(join(directory, 'load_mobile_easy_use.py'))}`,
    'mobile-easy-use-load',
  ];
  const { stdout } = await execFile('xcrun', [
    'python3', join(directory, 'run_lldb.py'), ...commands.flatMap(command => ['-o', command]),
  ], {
    env: {
      ...process.env,
      PYTHONPATH: [pythonPath.trim(), process.env.PYTHONPATH].filter(Boolean).join(':'),
      MOBILE_EASY_USE_LLDB_MODE: simulator ? 'simulator' : 'device',
      MOBILE_EASY_USE_LLDB_TARGET: deviceId,
      MOBILE_EASY_USE_LLDB_PID: String(pid),
      MOBILE_EASY_USE_LLDB_TIMEOUT: String(timeoutSeconds),
    },
  });
  const line = stdout.trim().split(/\r?\n/).findLast(line => line.startsWith('{'));
  if (!line) throw new Error('LLDB returned no loader result');
  return JSON.parse(line);
}

function validateLoadResult(result, pid) {
  if (result.pid !== pid) throw new Error(`Expected XCTest host PID ${pid}, got ${result.pid}`);
  if (result.ok !== true || !['loaded', 'already-loaded'].includes(result.loadState) || result.detachState !== 'detached') {
    throw new Error(`Unexpected loader result: ${JSON.stringify(result)}`);
  }
}
