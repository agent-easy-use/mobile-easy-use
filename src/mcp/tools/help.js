import { formatTargetHelp } from '../../help/target.js';
import { javascriptHelp, formatJavascriptHelp } from '../../help/javascript.js';

export const help = {
  name: 'help',
  description: 'Read the target syntax guide for UI operations, or the JavaScript guide with local type declaration paths.',
  inputSchema: {
    type: 'object',
    properties: { topic: { enum: ['js', 'target'] } },
    required: ['topic'],
    additionalProperties: false,
  },
  run(_client, { topic }) {
    if (topic === 'target') {
      const guide = formatTargetHelp('mcp');
      return { ok: true, result: { guide }, text: guide };
    }
    const result = javascriptHelp();
    return { ok: true, result, text: formatJavascriptHelp(result) };
  },
};
