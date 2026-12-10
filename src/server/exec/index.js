import * as sessions from '../sessions/manager.js';
import { loadEntryModule } from './modules.js';

export async function exec({ filePath, source, cwd, method = 'main', args, sessionId } = {}) {
  return sessions.run(sessionId, async session => {
    const sdk = session.sdkScript.exports;
    session.activeCwd = cwd;
    try {
      const path = await loadEntryModule(sdk, { filePath, source, cwd });
      return await sdk.callModule({ path, method, args });
    } finally {
      session.activeCwd = null;
    }
  });
}
