#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { javascriptHelp, formatJavascriptHelp } from '../help/javascript.js';
import { formatTargetHelp } from '../help/target.js';
import { formatWorkflow } from '../help/workflow.js';
import { parseArgs } from 'node:util';
import { requestWithServer } from '../client/lifecycle.js';
import * as drive from './drive/index.js';
import * as exec from './exec/index.js';
import * as inspect from './inspect/index.js';
import * as override from './override/index.js';
import * as server from './server/index.js';
import * as session from './session/index.js';
import * as test from './test/index.js';

const commands = new Map([
  ['session', session],
  ['drive', drive],
  ['inspect', inspect],
  ['override', override],
  ['exec', exec],
  ['test', test],
  ['server', server],
]);

async function main() {
  const [name, ...args] = process.argv.slice(2);
  if (name === '--version' || name === '-v') {
    const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    console.log(version);
    return;
  }
  if (!name || name === '--help' || name === '-h') {
    const entries = [...commands].map(([name, command]) => '  ' + name.padEnd(10) + command.summary);
    console.log([
      'MEU controls and inspects Android and iOS apps on devices and simulators.',
      'Usage: meu <command> [options]',
      '       meu --version | -v',
      '',
      'Commands',
      ...entries,
      '',
      formatWorkflow('cli'),
      '',
      'App commands use the only ready session. With multiple ready sessions, get an ID from meu session list and pass --session <id>.',
      'App commands write one JSON object to stdout. Check the exit code. On failure, read error.code and error.message.',
      'Use --port <port> to select the local backend (default: 48484).',
      'For action-specific help, try: meu inspect ui tree --help',
    ].join('\n'));
    return;
  }
  if (name === 'help') {
    const usage = 'Usage: meu help <js|target>';
    if (args.length === 1 && args[0] === 'target') console.log(formatTargetHelp('cli'));
    else if (args.length === 1 && args[0] === 'js') console.log(formatJavascriptHelp(javascriptHelp()));
    else if (!args.length || (args.length === 1 && ['--help', '-h'].includes(args[0]))) console.log(usage);
    else throw new Error(usage);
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
    if (command.helpFor) console.log(command.helpFor(positionals));
    else if (name === 'session') console.log(command.help);
    else console.log(`${command.help}\n  --port <port>  Backend port (default: 48484)`);
    return;
  }
  const port = Number(values.port);
  if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--port must be an integer between 1 and 65535');
  }
  const params = command.params(values, positionals);
  if (command === test) {
    process.exitCode = await test.run(port, params);
    return;
  }
  const response = command.run
    ? await command.run(port, params)
    : await requestWithServer(port, command.method, params, command.timeoutMs);
  if (!response.ok) return writeError(response.error);
  const output = command.output ? command.output(response.result, params) : response.result;
  writeJson(output);
}

function writeJson(output) {
  console.log(JSON.stringify(output));
  process.exitCode = output.error ? 1 : 0;
}

function writeError(error) {
  if (error.code === 'SESSION_REQUIRED') {
    error = { ...error, message: error.message + ' To select a session, pass --session <id> from meu session list.' };
  }
  writeJson({ error });
}

main().catch(error => {
  if (process.argv[2] === 'test') {
    console.error(error.message);
    process.exitCode = 1;
  } else {
    writeError({ code: 'INVALID_ARGUMENT', message: error.message });
  }
});
