import { execCommand } from './cli/index.js';

const modules = new Map();

const sdkExports = Object.freeze({
  execCommand,

  filterUnloadedModules(paths) {
    return paths.filter(path => !modules.get(path)?.namespace);
  },

  async loadModule({ path, source }) {
    const existing = modules.get(path);
    if (existing) return existing.ready;

    const entry = { namespace: null };
    entry.ready = Script.load(path, source).then(namespace => {
      entry.namespace = namespace;
    }).catch(error => {
      modules.delete(path);
      if (error.message === `module '${path}' already exists`) {
        throw new Error(`Module ${path} is already registered in Frida. Reconnect the session to reload it.`);
      }
      throw error;
    });
    modules.set(path, entry);
    return entry.ready;
  },

  async callModule({ path, method, args }) {
    const module = modules.get(path)?.namespace;
    if (!module) throw new Error(`Module not loaded: ${path}`);
    const fn = module[method];
    if (typeof fn !== 'function') throw new Error(`Function not found: ${path}.${method}`);
    return args === undefined ? fn() : fn(args);
  },

  async evalScript(scriptName, source) {
    return await Script.evaluate(scriptName, source);
  },

  collectGarbage() {
    globalThis.gc();
  },

  runtimeStatus() {
    return globalThis.runtimeStatus();
  },
});

function installRuntimeRpc() {
  Object.defineProperty(rpc, 'exports', {
    value: sdkExports,
    writable: false,
    configurable: false,
    enumerable: true,
  });
}

export { installRuntimeRpc };
