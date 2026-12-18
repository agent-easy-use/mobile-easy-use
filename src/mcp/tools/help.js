import { deviceGuide } from '../../help/device.js';
import { formatTargetHelp } from '../../help/target.js';
import { javascriptHelp, formatJavascriptHelp } from '../../help/javascript.js';

export const help = {
  name: 'help',
  description: 'Get help with device setup and availability checks, UI target syntax, or JavaScript APIs.',
  inputSchema: {
    type: 'object',
    properties: {
      topic: {
        enum: ['js', 'target', 'device'],
        description: 'Choose "device" to prepare and verify a device, "target" for UI selectors, or "js" for JavaScript APIs and type declarations.',
      },
    },
    required: ['topic'],
    additionalProperties: false,
  },
  run(_client, { topic }) {
    if (topic === 'target' || topic === 'device') {
      const guide = topic === 'device' ? deviceGuide : formatTargetHelp('mcp');
      return { ok: true, result: { guide }, text: guide };
    }
    const result = javascriptHelp();
    return { ok: true, result, text: formatJavascriptHelp(result) };
  },
};
