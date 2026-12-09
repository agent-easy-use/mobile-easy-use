import { buildCommand } from '../../client/commands/exec.js';
import { requestWithServer } from '../../client/lifecycle.js';
import { sessionArguments } from '../schema.js';

const options = {
  method: { type: 'string', pattern: '\\S', description: 'Exported function to invoke. Defaults to main.' },
  args: { description: 'JSON value passed as one argument to the exported function.' },
};

export const exec = {
  name: 'exec',
  description:
    'Execute a JavaScript ES module in the selected App session using a local file or inline code. Relative file paths use the MCP process working directory.',
  inputSchema: {
    type: 'object',
    oneOf: [
      sessionArguments({ file: { type: 'string', minLength: 1 }, ...options }, ['file']),
      sessionArguments({ code: { type: 'string' }, ...options }, ['code']),
    ],
  },
  async run(port, { file, code, session, method = 'main', args }) {
    const params = buildCommand({ file, code, session, method, args });
    const response = await requestWithServer(port, 'exec', params);
    if (!response.ok) return response;
    // MCP structuredContent requires an object even when the script returns a scalar.
    return { ...response, result: { result: response.result ?? null } };
  },
};
