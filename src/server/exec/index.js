import * as sessions from '../sessions/manager.js';
import { loadEntryModule } from './modules.js';

export async function exec({ script, cwd, args, sessionId, ...other } = {}) {
  const unexpected = Object.keys(other);
  if (unexpected.length) throw new Error('Unexpected exec parameters: ' + unexpected.join(', '));
  return sessions.run(sessionId, async session => {
    const sdk = session.sdkScript.exports;
    session.activeCwd = cwd;
    try {
      const { path, method } = await loadEntryModule(sdk, script, cwd);
      return await sdk.callModule({ path, method, args });
    } finally {
      session.activeCwd = null;
    }
  });
}

export async function execCommand({ command, sessionId, cwd }) {
  return sessions.run(sessionId, async session => {
    const sdk = session.sdkScript.exports;
    const prepared = { ...command };
    for (const [key, script] of Object.entries(command)) {
      const androidCondition = key === 'condition' && session.target.platform === 'android';
      if (key.endsWith('Js') || androidCondition) prepared[key] = await loadEntryModule(sdk, script, cwd);
    }
    return sdk.execCommand(prepared);
  });
}
