import { start, stop, restart, status } from '../../client/lifecycle.js';

const actions = { start, stop, restart, status };

export const server = {
  name: 'server',
  description: 'Manage the local MEU backend. Stop and restart close all sessions on the selected port.',
  inputSchema: {
    type: 'object',
    properties: { action: { enum: ['status', 'start', 'stop', 'restart'] } },
    required: ['action'],
    additionalProperties: false,
  },
  run(port, { action }) {
    return actions[action](port);
  },
};
