#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { request } from '../client/request.js';
import { requestWithServer } from '../client/lifecycle.js';
import * as drive from './drive/index.js';
import * as exec from './exec/index.js';
import * as inspect from './inspect/index.js';
import * as override from './override/index.js';
import * as server from './server/index.js';
import * as session from './session/index.js';

const commands = new Map([
  ['drive', drive],
  ['exec', exec],
  ['inspect', inspect],
  ['override', override],
  ['server', server],
  ['session', session],
]);

async function main() {
  const [name, ...args] = process.argv.slice(2);
  if (!name || name === '--help' || name === '-h') {
    console.log(`Usage: meu <${[...commands.keys()].join('|')}> [options]\nUse meu <command> --help for details.`);
    return;
  }
  let command = commands.get(name);
  if (!command) throw new Error(`Unknown command: ${name}`);
  if (command.subcommands) {
    const action = args.shift();
    if (action === '--help' || action === '-h') {
      console.log(command.help);
      return;
    }
    const subcommand = command.subcommands.get(action);
    if (!subcommand) throw new Error(command.help);
    command = subcommand;
  }
  const { values, positionals } = parseArgs({ args, allowPositionals: command.allowPositionals ?? false, options: {
    ...command.options,
    port: { type: 'string', default: '48484' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log(`${command.help}\n  --port <port>  Backend port (default: 48484)`);
    return;
  }
  const port = Number(values.port);
  if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--port must be an integer between 1 and 65535');
  }
  const params = command.params(values, positionals);
  const send = command.autoStart === false ? request : requestWithServer;
  const response = command.run
    ? await command.run(port, params)
    : await send(port, command.method, params, command.timeoutMs);
  const { id, ...output } = response;
  console.log(JSON.stringify(output));
  process.exitCode = response.ok ? 0 : 1;
}

main().catch(error => {
  console.log(JSON.stringify({ ok: false, result: null, error: {
    code: 'INVALID_ARGUMENT', message: error.message,
  } }));
  process.exitCode = 1;
});
