import { withProgress } from './progress.js';
import { execCommand } from './cli/index.js';
import { filterUnloadedModules, loadModule, getModuleFunction } from './modules.js';

const sdkExports = {
  execCommand,
  filterUnloadedModules,
  loadModule,

  async callModule({ path, method, args, progressId }) {
    const fn = getModuleFunction({ path, method });
    return withProgress(progressId, () => args === undefined ? fn() : fn(args));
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
};

function installRuntimeRpc(platformExports = {}) {
  Object.defineProperty(rpc, 'exports', {
    value: Object.freeze({ ...platformExports, ...sdkExports }),
    writable: false,
    configurable: false,
    enumerable: true,
  });
}

export { installRuntimeRpc };
