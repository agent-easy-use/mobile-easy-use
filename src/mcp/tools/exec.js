import { buildCommand } from '../../client/commands/exec.js';
import { requestWithServer } from '../../client/lifecycle.js';
import { jsHelp, sessionArguments } from '../schema.js';

export const exec = {
  name: 'exec',
  description: 'Execute an ES module in the selected App session. Relative paths use the MCP working directory.',
  inputSchema: sessionArguments({
    script: { type: 'string', pattern: '\\S', description: 'Inline ESM with a default function, or ./file.js[#export]. Files also default to the default export. ' + jsHelp },
    args: { description: 'JSON value passed as one argument to the exported function.' },
  }, ['script']),
  async run(port, { script, session, args }) {
    const params = buildCommand({ script, session, args });
    const response = await requestWithServer(port, 'exec', params);
    if (!response.ok) return response;
    // MCP structuredContent requires an object even when the script returns a scalar.
    return { ...response, result: { result: response.result ?? null } };
  },
};
