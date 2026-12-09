import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const iosLoadScriptPath = path.resolve('src/server/ios/loader/load-mobile-easy-use.sh');
const iosRunnerScriptPath = path.resolve('src/server/ios/runner/serve-runner.sh');

test('iOS Loader resolves a device bundle ID and attaches its PID', async (t) => {
  if (process.platform !== 'darwin') {
    t.skip('the LLDB wrapper is macOS-only');
    return;
  }

  const fakeBin = await mkdtemp(path.join(os.tmpdir(), 'meu-ios-cli-'));
  t.after(async () => rm(fakeBin, { recursive: true, force: true }));

  const fakeSleep = path.join(fakeBin, 'sleep');
  await writeFile(fakeSleep, `#!/bin/bash
if [[ "$1" == "2" ]]; then exit 0; fi
exec /bin/sleep "$@"
`, 'utf8');
  await chmod(fakeSleep, 0o755);

  const fakeXcrun = path.join(fakeBin, 'xcrun');
  await writeFile(fakeXcrun, `#!/bin/bash
if [[ "$1" == "devicectl" ]]; then
  command="$*"
  if [[ " $command " == *" --console "* ]]; then
    while true; do sleep 1; done
  fi
  if [[ " $* " != *" --timeout 5 "* ]]; then
    echo "missing CoreDevice timeout" >&2
    exit 2
  fi
  if [[ " $* " == *" --terminate-existing "* ]]; then
    echo "must preserve an already-running process" >&2
    exit 2
  fi
  json_output=""
  log_output=""
  while [[ $# -gt 0 ]]; do
    if [[ "$1" == "--json-output" ]]; then
      json_output="$2"
      shift 2
      continue
    fi
    if [[ "$1" == "--log-output" ]]; then
      log_output="$2"
      shift 2
      continue
    fi
    shift
  done
  [[ -n "$json_output" && -n "$log_output" ]] || exit 2
  if [[ " $command " == *" device info details "* ]]; then
    printf '{"result":{"identifier":"CORE-DEVICE-ID","hardwareProperties":{"udid":"HARDWARE-UDID"}}}' > "$json_output"
    exit 0
  fi
  if [[ " $command " == *" device process launch "* && " $command " == *" com.example.TestApp "* ]]; then
    printf '{"result":{"process":{"processIdentifier":2468,"executable":"file:///TestApp/TestApp"}}}' > "$json_output"
    exit 0
  fi
  if [[ " $command " == *" device info apps "* ]]; then
    printf '{"result":{"apps":[{"url":"file:///TestApp/"}]}}' > "$json_output"
    exit 0
  fi
  if [[ " $command " == *" device info ddiServices "* ]]; then
    printf '{"result":{"isUsable":true}}' > "$json_output"
    exit 0
  fi
  if [[ " $command " == *" device info processes "* ]]; then
    printf '{"result":{"runningProcesses":[{"processIdentifier":2468,"executable":"file:///TestApp/TestApp"}]}}' > "$json_output"
    exit 0
  fi
  echo "unexpected CoreDevice command: $command" >&2
  exit 2
fi
if [[ "$1 $2" == "lldb -P" ]]; then exit 0; fi
if [[ "$1" != "python3" || "$2" != */run_lldb.py ]]; then
  exit 2
fi
[[ "$MOBILE_EASY_USE_LLDB_MODE" == "device" ]] || exit 2
[[ "$MOBILE_EASY_USE_LLDB_TARGET" == "Test iPhone" ]] || exit 2
[[ "$MOBILE_EASY_USE_LLDB_PID" == "2468" ]] || exit 2
[[ "$MOBILE_EASY_USE_LLDB_TIMEOUT" == "5" ]] || exit 2
[[ " $* " == *" settings set target.preload-symbols false "* ]] || exit 2
[[ " $* " == *" settings set symbols.enable-external-lookup false "* ]] || exit 2
[[ " $* " == *" settings set symbols.load-on-demand true "* ]] || exit 2
[[ " $* " == *" settings set target.memory-module-load-level minimal "* ]] || exit 2
[[ " $* " != *" settings set target.process.run-all-threads "* ]] || exit 2
[[ " $* " != *" lldb.debugger.SetAsync(True) "* ]] || exit 2
[[ " $* " == *" device list "* ]] || exit 2
[[ " $* " == *" device select \\"HARDWARE-UDID\\" "* ]] || exit 2
[[ " $* " == *" device process attach -p 2468 "* ]] || exit 2
[[ " $* " == *" mobile-easy-use-load "* ]] || exit 2
printf '{"ok":true,"pid":2468,"attachState":"stopped","images":{"MobileEasyUse.dylib":[{}],"MobileEasyUseRuntime.dylib":[{}]},"detachState":"detached"}\n'
`, 'utf8');
  await chmod(fakeXcrun, 0o755);

  const result = spawnSync(
    iosLoadScriptPath,
    [
      '--device', 'Test iPhone',
      '--bundle-id', 'com.example.TestApp',
      '--timeout', '5',
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` },
      timeout: 30_000,
    },
  );

  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /device 'Test iPhone' and process 2468/);
  assert.match(result.stdout, /"attachState":"stopped"/);
  assert.match(result.stdout, /"MobileEasyUseRuntime\.dylib"/);
  assert.match(result.stdout, /"detachState":"detached"/);
});

test('iOS Loader rejects the removed --process option', () => {
  const result = spawnSync(
    iosLoadScriptPath,
    ['--device', 'Test iPhone', '--process', 'TestApp'],
    { encoding: 'utf8' },
  );

  assert.equal(result.status, 2);
  assert.match(result.stderr, /Unknown argument: --process/);
  assert.doesNotMatch(result.stderr, /--process NAME/);
});

test('iOS Runner help does not require an installed Runner artifact', () => {
  const result = spawnSync(
    'bash',
    [iosRunnerScriptPath, '--runner-root', '/path/that/does/not/exist', '--help'],
    { encoding: 'utf8' },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /serve-runner\.sh --simulator/);
});

test('iOS Runner rejects an unavailable explicit artifact root', () => {
  const missingRoot = `/path/that/does/not/exist-${process.pid}`;
  const result = spawnSync(
    'bash',
    [iosRunnerScriptPath, '--simulator', 'SIMULATOR-UDID', '--runner-root', missingRoot],
    { encoding: 'utf8' },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, new RegExp(`unavailable at '${missingRoot}'`));
  assert.match(result.stderr, /Runner version file/);
});

test('iOS Runner requires an explicit artifact root from the Host', () => {
  const meuHome = `/path/that/does/not/exist-${process.pid}`;
  const result = spawnSync(
    'bash',
    [iosRunnerScriptPath, '--simulator', 'SIMULATOR-UDID'],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        MEU_HOME: meuHome,
      },
    },
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /unavailable at ''/);
  assert.match(result.stderr, /Pass --runner-root from the Host/);
});

test('iOS Loader reports a cold-launch timeout without retrying or attaching', async (t) => {
  if (process.platform !== 'darwin') {
    t.skip('the LLDB wrapper is macOS-only');
    return;
  }

  const fakeBin = await mkdtemp(path.join(os.tmpdir(), 'meu-ios-coredevice-'));
  t.after(async () => rm(fakeBin, { recursive: true, force: true }));

  const fakeSleep = path.join(fakeBin, 'sleep');
  await writeFile(fakeSleep, `#!/bin/bash
if [[ "$1" == "2" ]]; then exit 0; fi
exec /bin/sleep "$@"
`, 'utf8');
  await chmod(fakeSleep, 0o755);

  const attemptFile = path.join(fakeBin, 'coredevice-attempts');
  const fakeXcrun = path.join(fakeBin, 'xcrun');
  await writeFile(fakeXcrun, `#!/bin/bash
if [[ "$1" == "devicectl" ]]; then
  command="$*"
  if [[ " $command " == *" --console "* ]]; then
    while true; do sleep 1; done
  fi
  if [[ " $* " != *" --timeout 5 "* ]]; then
    echo "missing CoreDevice timeout" >&2
    exit 2
  fi
  json_output=""
  log_output=""
  while [[ $# -gt 0 ]]; do
    if [[ "$1" == "--json-output" ]]; then
      json_output="$2"
      shift 2
      continue
    fi
    if [[ "$1" == "--log-output" ]]; then
      log_output="$2"
      shift 2
      continue
    fi
    shift
  done
  [[ -n "$json_output" && -n "$log_output" ]] || exit 2
  if [[ " $command " == *" device info details "* ]]; then
    printf '{"result":{"identifier":"CORE-DEVICE-ID","hardwareProperties":{"udid":"HARDWARE-UDID"}}}' > "$json_output"
    exit 0
  fi
  if [[ " $command " == *" device info apps "* ]]; then
    printf '{"result":{"apps":[{"url":"file:///TestApp/"}]}}' > "$json_output"
    exit 0
  fi
  if [[ " $command " == *" device info ddiServices "* ]]; then
    printf '{"result":{"isUsable":true}}' > "$json_output"
    exit 0
  fi
  if [[ " $command " == *" device info processes "* ]]; then
    printf '{"result":{"runningProcesses":[]}}' > "$json_output"
    exit 0
  fi
  [[ " $command " == *" device process launch "* ]] || exit 2
  attempt=0
  if [[ -f "${attemptFile}" ]]; then
    attempt="$(<"${attemptFile}")"
  fi
  attempt=$((attempt + 1))
  printf '%s' "$attempt" > "${attemptFile}"
  if (( attempt < 3 )); then
    echo "ERROR: Timed out waiting for CoreDeviceService to fully initialize." > "$log_output"
    exit 1
  fi
  printf '{"result":{"process":{"processIdentifier":2468,"executable":"file:///TestApp"}}}' > "$json_output"
  exit 0
fi
if [[ "$1 $2" == "lldb -P" ]]; then exit 0; fi
if [[ "$1" != "python3" || "$2" != */run_lldb.py ]]; then
  exit 2
fi
[[ "$MOBILE_EASY_USE_LLDB_MODE" == "device" ]] || exit 2
[[ "$MOBILE_EASY_USE_LLDB_TARGET" == "Test iPhone" ]] || exit 2
[[ "$MOBILE_EASY_USE_LLDB_PID" == "2468" ]] || exit 2
[[ "$MOBILE_EASY_USE_LLDB_TIMEOUT" == "5" ]] || exit 2
[[ " $* " != *" settings set target.process.run-all-threads "* ]] || exit 2
[[ " $* " == *" device select \\"HARDWARE-UDID\\" "* ]] || exit 2
[[ " $* " == *" device process attach -p 2468 "* ]] || exit 2
[[ " $* " == *" mobile-easy-use-load "* ]] || exit 2
printf '{"ok":true,"pid":2468,"attachState":"stopped","images":{"MobileEasyUse.dylib":[{}],"MobileEasyUseRuntime.dylib":[{}]},"detachState":"detached"}\n'
`, 'utf8');
  await chmod(fakeXcrun, 0o755);

  const result = spawnSync(
    iosLoadScriptPath,
    [
      '--device', 'Test iPhone',
      '--bundle-id', 'com.example.TestApp',
      '--timeout', '5',
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` },
      timeout: 30_000,
    },
  );

  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  assert.equal(await readFile(attemptFile, 'utf8'), '1');
  assert.match(result.stderr, /Failed to launch .* in a stopped state/);
  assert.match(result.stderr, /Timed out waiting for CoreDeviceService/);
  assert.doesNotMatch(result.stdout, /Starting LLDB|"ok":true/);
});

test('iOS Loader dynamically loads a booted simulator after dyld startup', async (t) => {
  if (process.platform !== 'darwin') {
    t.skip('the simulator loader is macOS-only');
    return;
  }

  const fakeBin = await mkdtemp(path.join(os.tmpdir(), 'meu-ios-simulator-'));
  const fakeApp = path.join(fakeBin, 'ApiDemo.app');
  const frameworks = path.join(fakeApp, 'Frameworks');
  await mkdir(frameworks, { recursive: true });
  await writeFile(path.join(fakeApp, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>ApiDemo</string></dict></plist>
`, 'utf8');
  await writeFile(path.join(frameworks, 'MobileEasyUse.dylib'), 'bridge', 'utf8');
  await writeFile(path.join(frameworks, 'MobileEasyUseRuntime.dylib'), 'runtime', 'utf8');
  const commandLog = path.join(fakeBin, 'commands');
  const pidFile = path.join(fakeBin, 'pid');
  t.after(async () => {
    try { process.kill(Number(await readFile(pidFile, 'utf8')), 'SIGKILL'); } catch { }
    await rm(fakeBin, { recursive: true, force: true });
  });

  const fakeXcrun = path.join(fakeBin, 'xcrun');
  await writeFile(fakeXcrun, `#!/bin/bash
if [[ "$1" == "devicectl" ]]; then
  echo "simulator flow must not call CoreDevice" >&2
  exit 2
fi
if [[ "$1" == "simctl" && "$2" == "getenv" ]]; then
  echo "SIMULATOR-UDID"
  exit 0
fi
if [[ "$1" == "simctl" && "$2" == "get_app_container" ]]; then
  echo "${fakeApp}"
  exit 0
fi
if [[ "$1" == "simctl" && "$2" == "launch" ]]; then
  printf 'launch-env=%s\n' "\${SIMCTL_CHILD_DYLD_INSERT_LIBRARIES:-}" > "${commandLog}"
  /usr/bin/python3 -c 'import socket,time; s=socket.socket(); s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1); s.bind(("127.0.0.1",8484)); s.listen(); time.sleep(30)' </dev/null >/dev/null 2>&1 &
  child_pid=$!
  printf '%s' "$child_pid" > "${pidFile}"
  echo "com.example.TestApp: $child_pid"
  exit 0
fi
if [[ "$1 $2" == "lldb -P" ]]; then exit 0; fi
if [[ "$1" == "python3" && "$2" == */run_lldb.py ]]; then
  [[ "$MOBILE_EASY_USE_LLDB_MODE" == "simulator" ]] || exit 2
  [[ "$MOBILE_EASY_USE_LLDB_TARGET" == "iPhone Test" ]] || exit 2
  printf 'lldb=%s\n' "$*" >> "${commandLog}"
  printf '%s\n' '${JSON.stringify({
    ok: true,
    mode: 'simulator',
    target: 'iPhone Test',
    pid: 1234,
    attachState: 'stopped',
    imagePath: `${fakeApp}/Frameworks/MobileEasyUse.dylib`,
    imageToken: null,
    loadState: 'loaded',
    loadMethod: 'dyld-program-running+sbtarget-dlopen',
    images: {
      'MobileEasyUse.dylib': [{ path: `${fakeApp}/Frameworks/MobileEasyUse.dylib` }],
      'MobileEasyUseRuntime.dylib': [{ path: `${fakeApp}/Frameworks/MobileEasyUseRuntime.dylib` }],
    },
    detachState: 'detached',
  })}'
  exit 0
fi
echo "simulator flow invoked an unknown command: $*" >&2
exit 2
`, 'utf8');
  await chmod(fakeXcrun, 0o755);

  const result = spawnSync(
    iosLoadScriptPath,
    [
      '--simulator', 'iPhone Test',
      '--bundle-id', 'com.example.TestApp',
      '--timeout', '5',
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${fakeBin}:${process.env.PATH}` },
      timeout: 10_000,
    },
  );

  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /"attachState":"stopped"/);
  assert.match(result.stdout, /"loadMethod":"dyld-program-running\+sbtarget-dlopen"/);
  assert.match(result.stdout, /"MobileEasyUseRuntime\.dylib"/);
  const commands = await readFile(commandLog, 'utf8');
  assert.match(commands, /^launch-env=$/m);
  assert.match(commands, /lldb=.*process attach --pid/);
  assert.match(commands, /lldb=.*mobile-easy-use-load/);
});

test('Host runtime scripts are valid shell programs', () => {
  for (const script of [iosLoadScriptPath, iosRunnerScriptPath]) {
    const result = spawnSync('bash', ['-n', script], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${script}: ${result.stderr}`);
  }
});
