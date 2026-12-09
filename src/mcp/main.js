#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { handleMessage } from './protocol.js';

const { values } = parseArgs({ options: { port: { type: 'string', default: '48484' } } });
const port = Number(values.port);
if (!/^\d+$/.test(values.port) || port < 1 || port > 65535) {
  throw new Error('--port must be an integer between 1 and 65535');
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
input.on('line', (line) => {
  if (!line.trim()) return;
  void handleMessage(line, port).then((reply) => {
    if (reply) process.stdout.write(JSON.stringify(reply) + '\n');
  });
});
