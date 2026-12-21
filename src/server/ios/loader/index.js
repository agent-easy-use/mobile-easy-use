import { execFile as execFileCallback } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { sessionError } from '../../sessions/target.js';
import { log } from '../../log.js';

const execFile = promisify(execFileCallback);
const script = fileURLToPath(new URL('./load-mobile-easy-use.sh', import.meta.url));

/**
 * 在连接 Frida 前加载 App runtime。脚本负责启动 App、通过 LLDB 加载并 detach。
 * 已加载时复用；不持有长期资源，Session 关闭时不卸载 App 内的原生库。
 */
export async function loadIOSRuntime({ deviceId, appId, simulator }) {
  log('loader', `loading device=${deviceId} app=${appId}`);
  let stdout;
  try {
    ({ stdout } = await execFile('bash', [script, simulator ? '--simulator' : '--device', deviceId, '--bundle-id', appId], {
      encoding: 'utf8', maxBuffer: 1024 * 1024,
    }));
  } catch (error) {
    const detail = [error.stderr, error.stdout].filter(value => value?.trim()).join('\n') || error.message;
    log('loader', `failed device=${deviceId} app=${appId}\n${detail}`);
    const reason = detail.match(/NSLocalizedFailureReason = (.+)/)?.[1] ?? detail.trim().split(/\r?\n/, 1)[0];
    const summary = reason.length > 500 ? `${reason.slice(0, 500)}…` : reason;
    // LLDB can print startup logs before the actual image loading error.
    const imageFailure = detail.includes('MobileEasyUse simulator image is missing:')
      || detail.includes('MobileEasyUse simulator Runtime did not listen on port 8484')
      || detail.includes('MobileEasyUse images are in an inconsistent state')
      || /(?:direct|continued) dlopen (?:failed|returned a null|did not return)/.test(detail);
    const message = `iOS runtime load failed: ${summary}\nSee server logs for full loader output.`;
    throw sessionError('RUNTIME_LOAD_FAILED', imageFailure ? `${message}\nRun "meu integrate --help" for app integration instructions.` : message, { cause: error });
  }
  const line = stdout.trim().split(/\r?\n/).findLast(line => line.startsWith('{'));
  if (!line) throw new Error('iOS runtime loader returned no result');
  const result = JSON.parse(line);
  if (result.ok !== true || !['loaded', 'already-loaded'].includes(result.loadState)
    || result.detachState !== 'detached') {
    throw sessionError('RUNTIME_LOAD_FAILED', `iOS runtime load failed: ${line}`);
  }
  if (!Number.isSafeInteger(result.pid) || result.pid <= 0) throw new Error('iOS runtime loader returned an invalid PID');
  log('loader', `${result.loadState} device=${deviceId} app=${appId} pid=${result.pid}; LLDB detached`);
  return result.pid;
}
