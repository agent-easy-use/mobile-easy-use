import { javascriptHelp, formatJavascriptHelp } from '../../help/javascript.js';

export const help = {
  name: 'help',
  description: 'Read the MEU JavaScript guide and locate installed MEU and Frida type declarations.',
  inputSchema: {
    type: 'object',
    properties: { topic: { const: 'js' } },
    required: ['topic'],
    additionalProperties: false,
  },
  run() {
    const result = javascriptHelp();
    return { ok: true, result, text: formatJavascriptHelp(result) };
  },
};
