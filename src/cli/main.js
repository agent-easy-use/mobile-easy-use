#!/usr/bin/env node
import { javascriptHelp, formatJavascriptHelp } from '../help/javascript.js';
import { parseArgs } from 'node:util';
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
    console.log(`Usage: meu <${[...commands.keys()].join('|')}> [options]\nUse meu <command> --help for details.\nUse meu help js for the JavaScript guide and local declaration paths.`);
    return;
  }
  if (name === 'help') {
    if (args.length === 1 && args[0] === 'js') console.log(formatJavascriptHelp(javascriptHelp()));
    else if (!args.length || (args.length === 1 && ['--help', '-h'].includes(args[0]))) console.log('Usage: meu help js');
    else throw new Error('Usage: meu help js');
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
    if (name === 'session') console.log(command.help);
    else console.log(`${command.help}\n  --port <port>  Backend port (default: 48484)`);
    return;
  }
  const port = Number(values.port);
  if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--port must be an integer between 1 and 65535');
  }
  const params = command.params(values, positionals);
  const response = command.run
    ? await command.run(port, params)
    : await requestWithServer(port, command.method, params, command.timeoutMs);
  const { id, ...output } = response;
  if (output.error?.code === 'SESSION_REQUIRED') {
    output.error = { ...output.error, message: output.error.message + ' To select a session, pass --session <id> from meu session list.' };
  }
  console.log(JSON.stringify(output));
  process.exitCode = response.ok ? 0 : 1;
}

main().catch(error => {
  console.log(JSON.stringify({ ok: false, result: null, error: {
    code: 'INVALID_ARGUMENT', message: error.message,
  } }));
  process.exitCode = 1;
});
