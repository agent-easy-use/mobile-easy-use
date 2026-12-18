import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { DeviceManager } from 'frida';
import { getGadgetDevice } from '../../sessions/gadget.js';
import { prepare, meuHome } from './environment.js';
import { installedRunnerArgs } from './installed-runner.js';
import { sessionError } from '../../sessions/target.js';
import { log } from '../../log.js';

const version = (await readFile(new URL('./version', import.meta.url), 'utf8')).trim();
const activeDevices = new Set();

// One Runner binds one App. A second Session on the same device must not rebind it.
export class IOSRunner {
  constructor(target, onDisconnect) {
    this.name = 'iOS XCTest Runner';
    this.target = target;
    this.onDisconnect = onDisconnect;
    this.manager = null;
    this.child = null;
    this.session = null;
    this.script = null;
    this.reserved = false;
    this.ready = false;
    this.closing = false;
    this.closePromise = null;
    this.output = '';
  }

  async open() {
    if (activeDevices.has(this.target.deviceId)) throw new Error('An iOS Runner is already active for this device');
    activeDevices.add(this.target.deviceId);
    this.reserved = true;
    try {
      // Runner assets use the independently maintained version in this directory.
      const root = join(meuHome(), 'ios', version, 'runner');
      const source = await readFile(new URL('../../../../sdk/dist/ios-xctest-driver.js', import.meta.url), 'utf8');
      const { args, destination, runnerId } = await prepare(this.target);
      this.destination = destination;
      const launcher = fileURLToPath(new URL('./serve-runner.sh', import.meta.url));
      let installedArgs;
      if (destination.physical) {
        this.runDirectory = await mkdtemp(join(tmpdir(), 'meu-xctest-'));
        installedArgs = await installedRunnerArgs(destination.destinationId, runnerId, this.target.appId, this.runDirectory);
      }
      this.child = spawn(installedArgs ? 'xcodebuild' : 'bash', installedArgs ?? [launcher, ...args, '--runner-root', root], {
        detached: true, stdio: ['ignore', 'pipe', 'pipe'],
      });
      const collect = chunk => { this.output = (this.output + chunk.toString()).slice(-16384); };
      this.child.stdout.on('data', collect);
      this.child.stderr.on('data', collect);
      this.child.on('exit', () => this.disconnected('Runner process exited'));
      await once(this.child, 'spawn');
      log('runner', `starting ${installedArgs ? 'installed Runner' : 'version=' + version} device=${this.target.deviceId}`);
      this.manager = new DeviceManager();
      const device = await getGadgetDevice(this.manager, this.target, 8485);
      const deadline = Date.now() + 180000;
      let lastError;
      while (Date.now() < deadline) {
        if (this.child.exitCode !== null || this.child.signalCode !== null) throw new Error('Runner process exited during startup');
        // Only retry transport readiness; driver loading/binding errors must surface directly.
        try { this.session = await device.attach('Gadget'); break; }
        catch (error) { lastError = error; await delay(100); }
      }
      if (!this.session) throw new Error(`Timed out waiting for Runner: ${lastError?.message}`);
      this.session.detached.connect(() => this.disconnected('Runner Frida session detached'));
      this.script = await this.session.createScript(source, { name: 'meu-ios-xctest-driver' });
      this.script.logHandler = () => {};
      this.script.message.connect(message => {
        if (message.type === 'error') log('runner', message.stack ?? message.description);
      });
      this.script.destroyed.connect(() => this.disconnected('Runner driver destroyed'));
      await this.script.load();
    } catch (error) {
      if (error.code === 'DEVICE_UNAVAILABLE' || error.code === 'TRANSPORT_FAILED') throw error;
      throw sessionError('RUNNER_START_FAILED', `Failed to start iOS Runner: ${error.message}\n${this.output}`, { cause: error });
    }
  }

  // Session calls bind only after both the App SDK and Runner driver are loaded.
  async bind() {
    await this.script.exports.bind(this.target.appId);
    const status = await this.script.exports.status();
    if (!status?.available || status.driver !== 'xctest' || status.appId !== this.target.appId) {
      throw new Error(`Unexpected Runner status: ${JSON.stringify(status)}`);
    }
    if (this.session.isDetached() || this.script.isDestroyed
      || this.child.exitCode !== null || this.child.signalCode !== null) {
      throw new Error('Runner disconnected during startup');
    }
    this.ready = true;
    log('runner', `ready device=${this.target.deviceId} app=${this.target.appId}`);
  }

  perform(command) {
    if (!this.ready || this.closing) throw new Error('RUNNER_UNAVAILABLE: iOS Runner is not ready');
    return this.script.exports.perform(command);
  }

  disconnected(reason) {
    if (this.ready && !this.closing) {
      this.ready = false;
      this.onDisconnect(reason);
    }
  }

  close() {
    this.closing = true;
    this.closePromise ??= this.release().catch(error => { this.closePromise = null; throw error; });
    return this.closePromise;
  }

  async release() {
    const errors = [];
    const attempt = async action => { try { await action(); } catch (error) { errors.push(error); } };
    await attempt(async () => {
      if (this.script && !this.script.isDestroyed) await this.script.unload();
      this.script = null;
    });
    await attempt(async () => {
      if (this.session && !this.session.isDetached()) await this.session.detach();
      this.session = null;
    });
    await attempt(async () => {
      if (this.manager) await this.manager.close();
      this.manager = null;
    });
    await attempt(() => this.stopProcess());
    if (this.runDirectory) await attempt(() => rm(this.runDirectory, { recursive: true, force: true }));
    if (errors.length) throw new AggregateError(errors, 'Failed to release iOS Runner');
    if (this.reserved) activeDevices.delete(this.target.deviceId);
    this.reserved = false;
    this.ready = false;
    log('runner', `released device=${this.target.deviceId}`);
  }

  async stopProcess() {
    const child = this.child;
    if (!child?.pid) return;
    const kill = signal => {
      try { process.kill(-child.pid, signal); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    };
    const exited = child.exitCode !== null || child.signalCode !== null ? Promise.resolve() : once(child, 'exit');
    kill('SIGTERM');
    const timer = setTimeout(() => kill('SIGKILL'), 2000);
    try { await exited; } finally { clearTimeout(timer); }
    this.child = null;
  }
}
