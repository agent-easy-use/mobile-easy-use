import * as sessions from '../sessions/manager.js';
import { loadEntryModule } from './modules.js';

// Both exec and CLI commands can ask the controller to resolve a source path.
// Keep the caller's working directory available until the SDK request finishes.
function runWithSdk(sessionId, cwd, operation, context) {
  return sessions.run(sessionId, async session => {
    session.activeCwd = cwd;
    try {
      return await operation(session.sdkScript.exports);
    } finally {
      session.activeCwd = null;
    }
  }, context);
}

export async function exec({ script, cwd, args, sessionId, ...other } = {}, context) {
  const unexpected = Object.keys(other);
  if (unexpected.length) throw new Error('Unexpected exec parameters: ' + unexpected.join(', '));
  return runWithSdk(sessionId, cwd, async sdk => {
    const { path, method } = await loadEntryModule(sdk, script, cwd);
    const progressId = context?.onProgress ? context.requestId : undefined;
    return sdk.callModule({ path, method, args, progressId });
  }, context);
}

export async function execCommand({ command, sessionId, cwd }) {
  return runWithSdk(sessionId, cwd, async sdk => {
    const prepared = { ...command };
    for (const [key, script] of Object.entries(command)) {
      if (key.endsWith('Js') || key === 'condition') prepared[key] = await loadEntryModule(sdk, script, cwd);
    }
    return sdk.execCommand(prepared);
  });
}
