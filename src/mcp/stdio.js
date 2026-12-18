import { createInterface } from 'node:readline';
import { handleMessage } from './protocol.js';

export function runMcp(client) {
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  input.on('line', (line) => {
    if (!line.trim()) return;
    void handleMessage(line, client).then((reply) => {
      if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
    });
  });
}
