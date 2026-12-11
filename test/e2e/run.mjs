import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { resolve, relative } from 'node:path';
import { mkdir, readFile, readdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { request } from '../../src/client/request.js';
import { buildCommand } from '../../src/client/commands/exec.js';
import { startServer } from '../../src/server/main.js';
import * as sessions from '../../src/server/sessions/manager.js';
import { runServerSuite } from './server-runtime.mjs';
import { command } from './command.mjs';
import * as ui from './output.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
process.chdir(root);
const { values } = parseArgs({ options: {
  platform: { type: 'string' }, device: { type: 'string' }, suite: { type: 'string', default: 'drive/click' },
  'reuse-app': { type: 'boolean', default: false }, timeout: { type: 'string', default: '60000' },
  'report-limit': { type: 'string', default: '10' },
  describe: { type: 'string' }, test: { type: 'string' },
  help: { type: 'boolean' },
} });
if (values.help) {
  console.log('npm run test:e2e -- --platform android|ios [--device ID] [--suite drive/click|all] [--reuse-app] [--timeout 60000] [--report-limit 10] [--describe NAME --test NAME]');
  process.exit(0);
}
if (values.test && !values.describe) throw new Error('--test requires --describe');
if (!['android', 'ios'].includes(values.platform)) throw new Error('--platform android|ios is required');
const timeout = Number(values.timeout);
if (!Number.isFinite(timeout) || timeout <= 0) throw new Error('--timeout must be positive milliseconds');
const platform = values.platform;
const runtime = await import(`./${platform}.mjs`);
const { appId } = runtime;
const config = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));
const reportLimit = Number(values['report-limit']);
if (!Number.isInteger(reportLimit) || reportLimit < 0) throw new Error('--report-limit must be a non-negative integer');
const artifact = resolve(root, config[platform].artifact);
const testsRoot = resolve(root, 'fixtures', platform, 'ApiDemo/tests');
const output = resolve('artifacts/e2e', `${new Date().toISOString().replaceAll(':', '-')}-${platform}-${process.pid}`);
await mkdir(output, { recursive: true });
const report = { platform, appId, deviceId: null, sdk: 'built from working tree',
  app: values['reuse-app'] ? 'existing installation (not rebuilt)' : 'prebuilt artifact (not rebuilt)',
  artifact: values['reuse-app'] ? null : artifact,
  suites: [], errors: [], ok: false };
const runStarted = Date.now();
ui.header(platform, values.suite);
let backend, sessionId, transport, workspace, stopApp;

async function callBackend(method, params, timeoutMs) {
  const response = await request(backend.address.port, method, params, timeoutMs);
  if (!response.ok) throw new Error(method + ': ' + response.error.message);
  return response.result;
}

async function connect() {
  const connection = await callBackend('session.connect', {
    platform, deviceId: report.deviceId, appId, endpoint: { host: '127.0.0.1', port: transport.port },
  }, 240000);
  sessionId = connection.sessionId;
  return connection;
}

function execute(file, method, args) {
  const params = buildCommand({ session: sessionId, script: file + '#' + method, args, cwd: root });
  return callBackend('exec', params, timeout);
}

async function bounded(promise, ms, label) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms);
    })]);
  } finally { clearTimeout(timer); }
}
async function discover(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'helpers') continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) result.push(...await discover(path));
    else if (entry.name.endsWith('.js')) result.push(path);
  }
  return result.sort();
}
try {
  // Discover capability directories; helpers and fixed image baselines are not suites.
  const files = (await Promise.all((await readdir(testsRoot, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && entry.name !== 'helpers' && entry.name !== 'baselines')
    .map(entry => discover(resolve(testsRoot, entry.name))))).flat();
  const selected = files.filter(file => values.suite === 'all' || (relative(testsRoot, file) === `${values.suite.replace(/\.js$/, '')}.js` || relative(testsRoot, file).startsWith(`${values.suite}/`)));
  const hostSuite = resolve(root, 'test/e2e/server-runtime.mjs');
  if (['server/runtime', 'all'].includes(values.suite)) selected.push(hostSuite);
  if (!selected.length) throw new Error(`No tests matched --suite ${values.suite}`);
  report.suites = selected.map(file => ({ file: relative(root, file), status: 'notRun' }));
  report.deviceId = await ui.step('Prepare simulator', () => runtime.selectDevice(values.device, output));
  report.system = await runtime.readSystem(report.deviceId);
  ui.detail(`${report.deviceId} · ${platform === 'ios' ? 'iOS' : 'Android'} ${report.system}`);
  await ui.step('Build SDK & presets', async () => {
    await command('npm', ['run', `build:${platform}`]);
    await command('node', [`skills/to-${platform}-presets/scripts/build-presets.mjs`]);
  });
  stopApp = await ui.step(values['reuse-app'] ? 'Prepare installed ApiDemo' : 'Install prebuilt ApiDemo',
    () => runtime.prepareApp(report.deviceId, values['reuse-app'], artifact));
  report.revision = await command('git', ['rev-parse', 'HEAD']);
  report.workingTree = await command('git', ['status', '--short']);
  await ui.step('Bundle test scripts', async () => {
    workspace = await mkdtemp(resolve(tmpdir(), 'meu-e2e-'));
    // Reuse the actual bridge instances installed by the production SDK, not duplicate runtimes or mocks.
    for (const [name, global] of [['java', 'Java'], ['objc', 'ObjC']]) {
      await writeFile(resolve(workspace, `${name}.js`), `export default globalThis.${global};\n`);
    }
    for (let i = 0; i < selected.length; i++) {
      const entry = selected[i] === hostSuite ? resolve(root, 'test/e2e/fixtures/write-binary.js') : selected[i];
      const bundle = resolve(workspace, `${i}.js`);
      await command('npm', ['exec', '--yes', '--package=esbuild-wasm@0.25.12', '--', 'esbuild', entry,
        '--bundle', '--format=esm', '--platform=neutral', '--target=es2020',
        `--alias:frida-java-bridge=${workspace}/java.js`, `--alias:frida-objc-bridge=${workspace}/objc.js`,
        `--define:__MEU_REPO_ROOT__=${JSON.stringify(root.replace(/\/$/, ''))}`, '--loader:.java=text', '--loader:.m=text', '--loader:.swift=text', `--outfile=${bundle}`, '--log-level=warning']);
    }
  });
  transport = await runtime.prepareConnection(report.deviceId);
  backend = await startServer({ port: 0 });
  await ui.step('Connect to App', connect);
  console.log();
  for (let i = 0; i < selected.length; i++) {
    const suite = report.suites[i];
    ui.start(selected[i] === hostSuite ? 'Run server/runtime' : `Run ${relative(testsRoot, selected[i]).replace(/\.js$/, '')}`);
    const started = Date.now();
    try {
      // Lifecycle fixtures deliberately leave a live override in the SDK, then verify
      // native behavior after unloading that runtime and loading a fresh one.
      if (selected[i].endsWith('.lifecycle.js')) {
        const file = resolve(workspace, `${i}.js`);
        const armed = await execute(file, 'arm');
        if (armed?.armed !== true) throw new Error('Lifecycle fixture did not verify its active override');
        if (armed.cleanup === 'script-unload') {
          // This fixture deliberately destroys the script before normal session cleanup.
          const { sdkScript, iosDebugger } = await sessions.run(sessionId, session => session);
          const attachment = await iosDebugger?.attachment;
          if (platform === 'ios' && !attachment) throw new Error('Lifecycle fixture has no attached LLDB session');
          await bounded(sdkScript.unload(), 15000, 'Lifecycle script unload');
          if (attachment) await bounded((async () => {
            while (!attachment.closed) await new Promise(resolve => setTimeout(resolve, 20));
          })(), 15000, 'LLDB detach after script unload');
        }
        await callBackend('session.close', { sessionId }, 15000);
        if (platform === 'ios') await runtime.activateApp(report.deviceId);
        await connect();
        const pid = await execute(file, 'pid');
        if (pid !== armed.pid) throw new Error('App restarted; script-unload cleanup was not verified');
      }
      const filter = values.describe ? { describe: values.describe, ...(values.test ? { test: values.test } : {}) } : undefined;
      suite.report = selected[i] === hostSuite
        ? await runServerSuite({ platform, port: backend.address.port, workspace, timeout, connect, filter, binaryFixture: `${i}.js` })
        : await execute(resolve(workspace, `${i}.js`), 'run', filter);
      if (!suite.report || !Array.isArray(suite.report.tests) || suite.report.total < 1) throw new Error('Invalid or empty Test report');
      suite.status = suite.report.ok === true && suite.report.failed === 0 && suite.report.notRun === 0
        && suite.report.passed === suite.report.total && suite.report.tests.every(test => test.status === 'passed') ? 'passed' : 'failed';
    } catch (error) {
      suite.status = 'failed';
      suite.error = error.stack ?? String(error);
    }
    suite.durationMs = Date.now() - started;
    ui.finish(suite.status === 'passed');
    if (suite.error) ui.error(suite.error);
    if (suite.status !== 'passed') break; // Do not continue in a potentially dirty App.
  }
} catch (error) {
  report.errors.push(error.stack ?? String(error));
} finally {
  ui.start('Clean up session');
  const errorsBeforeCleanup = report.errors.length;
  if (backend) {
    try { await bounded(backend.stop(), 20000, 'Stop E2E backend'); }
    catch (error) { report.errors.push(`Cleanup: ${error.message}`); }
  }
  if (transport?.cleanup) {
    try { await transport.cleanup(); }
    catch (error) { report.errors.push(`Transport cleanup: ${error.message}`); }
  }
  if (stopApp) {
    try { await stopApp(); }
    catch (error) { report.errors.push(`App cleanup: ${error.message}`); }
  }
  if (workspace) await rm(workspace, { recursive: true, force: true });
  ui.finish(report.errors.length === errorsBeforeCleanup);
  report.ok = report.errors.length === 0 && report.suites.length > 0 && report.suites.every(suite => suite.status === 'passed');
  await writeFile(resolve(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  for (const error of report.errors) ui.error(error);
  ui.summary(report, `${relative(root, output)}/report.json`, Date.now() - runStarted, reportLimit);
}
// Bound the CLI lifetime even when a timed-out Frida RPC is still pending.
process.exit(report.ok ? 0 : 1);
