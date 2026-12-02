import { readFile } from 'node:fs/promises';
import * as sessions from '../sessions/manager.js';

let nextModuleId = 0;

function rejectImports(source) {
  // TODO: 后续实现 import 检查。
}

export async function exec({ filePath, source, cwd, method = 'main', args, sessionId } = {}) {
  return sessions.run(sessionId, async session => {
    const code = filePath === undefined ? source : await readFile(filePath, 'utf8');
    rejectImports(code);
    const moduleName = `${filePath ?? '/meu/inline.js'}?exec=${++nextModuleId}`;
    session.activeCwd = cwd;
    try {
      return await session.sdkScript.exports.callFunction(moduleName, code, method, args === undefined ? [] : [args]);
    } finally {
      session.activeCwd = null;
    }
  });
}
