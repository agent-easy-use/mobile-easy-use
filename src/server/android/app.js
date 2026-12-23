import { sessionError } from '../sessions/target.js';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

export function adbPath() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  return sdk ? join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb') : 'adb';
}

// Only inspect the main process record; a package may have instrumented child processes.
function hasActiveInstrumentation(dump, appId, pid) {
  const lines = dump.split(/\r?\n/);
  const index = lines.findIndex(line =>
    /^  \*APP\* .*ProcessRecord\{/.test(line) && line.includes(` ${pid}:${appId}/`));
  if (index < 0) throw new Error(`Cannot find Android process record for ${appId} (PID ${pid})`);
  for (let i = index + 1; i < lines.length && /^    /.test(lines[i]); i++) {
    if (lines[i].trimStart().startsWith('mInstr=ActiveInstrumentation{')) return true;
  }
  return false;
}

export async function prepareAndroidApp({ deviceId, appId }, onProgress) {
  // adb shell 会在设备端拼接命令，因此先校验后续使用的包名。
  if (!/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)*$/.test(appId)) {
    throw new Error(`Invalid Android package name: ${appId}`);
  }
  const adb = adbPath();
  async function run(...args) {
    try {
      const { stdout } = await exec(adb, ['-s', deviceId, ...args], { timeout: 30000 });
      return stdout.trim();
    } catch (error) {
      if (error.code === 'ENOENT') throw new Error(`Cannot find adb (${adb}). Install Android SDK Platform-Tools and configure PATH or ANDROID_HOME.`, { cause: error });
      const detail = error.stderr?.trim() || error.stdout?.trim();
      if (detail) throw new Error(`adb (${deviceId}): ${detail}`, { cause: error });
      throw error;
    }
  }
  const shell = (...args) => run('shell', ...args);
  async function mainPid() {
    try {
      return await shell('pidof', appId);
    } catch (error) {
      if (error.code === 1 && !error.stderr?.trim() && !error.stdout?.trim()) return '';
      throw error;
    }
  }

  const pid = await mainPid();

  // 热启动先检查该 PID 的 mInstr。已有 Instrumentation 时直接复用，避免重复创建实例。
  const isInstrumented = async () => hasActiveInstrumentation(
    await shell('dumpsys', 'activity', 'processes', appId), appId, pid);
  if (pid && await isInstrumented()) {
    onProgress({ stage: 'app', message: 'Reusing the instrumented app process' });
    return;
  }

  // 冷启动时先确认当前用户已安装目标 App，便于区分缺少 APK 和缺少组件声明。
  if (!pid) {
    const packages = await shell('pm', 'list', 'packages', '--user', 'current', appId);
    if (!packages.split(/\r?\n/).includes('package:' + appId)) {
      throw sessionError('APP_NOT_INSTALLED', `Android package ${appId} is not installed on ${deviceId}`);
    }
  }

  // 两条启动路径都需要宿主 APK 已注册指向自身的 Instrumentation 组件。
  const component = appId + '/android.app.Instrumentation';
  const registrations = await shell('pm', 'list', 'instrumentation', appId);
  if (!registrations.split(/\r?\n/).includes(`instrumentation:${component} (target=${appId})`)) {
    throw new Error(`Missing MEU instrumentation in ${appId}.\nRun "meu integrate --help" for app integration instructions.`);
  }
  async function startInstrumentation(...flags) {
    const result = await shell('am', 'instrument', ...flags, component);
    if (/Error|Exception|INSTRUMENTATION_FAILED|Unknown option/i.test(result)) {
      throw new Error(`Cannot start ${component}: ${result}`);
    }
  }

  // 热启动只追加 Instrumentation，随后用原 PID 复查，保留用户当前页面。
  if (pid) {
    onProgress({ stage: 'app', message: 'Enabling Instrumentation in the running app' });
    await startInstrumentation('--no-restart');
    if (!await isInstrumented()) throw new Error(`Instrumentation did not activate for ${appId} (PID ${pid})`);
    return;
  }

  // 冷启动先解析宿主的入口 Activity，再启动 Instrumentation，最后打开页面并确认主进程仍在运行。
  const launcher = ['-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', '-p', appId];
  const activity = (await shell('cmd', 'package', 'resolve-activity', '--brief', ...launcher)).split(/\r?\n/).pop();
  if (!activity.startsWith(appId + '/') || !/^[\w.$]+$/.test(activity.slice(appId.length + 1))) throw new Error(`No launcher Activity resolved for ${appId}: ${activity}`);
  onProgress({ stage: 'app', message: 'Launching the app with Instrumentation' });
  await startInstrumentation();
  const launch = await shell('am', 'start', '-W', '-n', `'${activity}'`);
  if (!/^Status: ok$/m.test(launch)) throw new Error(`Cannot launch ${appId}: ${launch}`);
  if (!await mainPid()) throw new Error(`Android App ${appId} exited during startup`);
}
