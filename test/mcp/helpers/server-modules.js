import { readFile } from 'node:fs/promises';
import { SourceTextModule, SyntheticModule } from 'node:vm';

export async function loadModule(path, overrides) {
  const url = new URL(path, import.meta.url);
  const module = new SourceTextModule(await readFile(url, 'utf8'), {
    identifier: url.href,
    initializeImportMeta(meta) { meta.url = url.href; },
  });
  await module.link(async specifier => {
    const exports = overrides[specifier] ?? await import(specifier.startsWith('.') ? new URL(specifier, url).href : specifier);
    return new SyntheticModule(Object.keys(exports), function () {
      for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
    });
  });
  await module.evaluate();
  return module.namespace;
}

export function loadSession(deviceManager = { async close() {} }, overrides = {}) {
  return loadModule('../../../src/server/sessions/session.js', {
    '../android/app.js': { prepareAndroidApp: async () => {} },
    frida: { DeviceManager: class { constructor() { return deviceManager; } }, Cancellable: { withTimeout: timeout => ({ timeout }) } },
    ...overrides,
  });
}

export async function loadSessions(createLifecycle,
  resolveDevice = async target => ({ id: target.deviceId })) {
  const sessionModule = await loadSession();
  class TestSession extends sessionModule.Session {
    constructor(target) {
      super(target);
      this.lifecycle = createLifecycle(target);
    }

    async open(onDisconnect) {
      await this.lifecycle.open(reason => {
        if (this.state === 'closed' || this.state === 'closing') return;
        this.invalidate(reason);
        onDisconnect(this);
      });
      if (this.failure) throw this.failure;
    }

    async releaseResources() {
      await this.lifecycle.close();
    }
  }
  return loadModule('../../../src/server/sessions/manager.js', {
    './devices.js': { resolveDevice },
    './session.js': { Session: TestSession },
  });
}

export function loadExec(sessions) {
  return loadModule('../../../src/server/exec/index.js', { '../sessions/manager.js': sessions });
}

export async function loadServer(sessions) {
  return loadModule('../../../src/server/main.js', {
    './sessions/manager.js': sessions,
    './exec/index.js': await loadExec(sessions),
  });
}
