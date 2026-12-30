import { buildCommand } from '../../client/commands/exec.js';
import { jsHelp, sessionArguments } from '../schema.js';

export const exec = {
  name: 'exec',
  description: 'Execute an ES module in the selected App session. Relative paths use the MCP working directory. Each execution reloads the entry module. Imported dependencies are cached within the session. Start a new session to load changes to imported modules.',
  inputSchema: sessionArguments({
    script: { type: 'string', pattern: '\\S', description: 'Inline ESM with a default function, or ./file.js[#export]. Files also default to the default export. ' + jsHelp },
    args: { description: 'JSON value passed as one argument to the exported function.' },
  }, ['script']),
  async run(client, { script, session, args }) {
    const params = buildCommand({ script, session, args });
    const response = await client.requestWithServer('exec', params);
    if (!response.ok) return response;
    // MCP structuredContent requires an object even when the script returns a scalar.
    return { ...response, result: { result: response.result ?? null } };
  },
};
