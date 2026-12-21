import { readFileSync } from 'node:fs';
import { javascriptHelp, formatJavascriptHelp } from '../help/javascript.js';
import { deviceGuide } from '../help/device.js';
import { formatTargetHelp } from '../help/target.js';
import { formatWorkflow } from '../help/workflow.js';
import { parseArgs } from 'node:util';
import * as drive from './drive/index.js';
import * as exec from './exec/index.js';
import * as integrate from './integrate/index.js';
import * as inspect from './inspect/index.js';
import * as override from './override/index.js';
import * as server from './server/index.js';
import * as session from './session/index.js';
import * as test from './test/index.js';

const commands = new Map([
  ['integrate', integrate],
  ['session', session],
  ['drive', drive],
  ['inspect', inspect],
  ['override', override],
  ['exec', exec],
  ['test', test],
  ['server', server],
]);

async function execute([name, ...args], client) {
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
      'For action-specific help, try: meu inspect ui tree --help',
    ].join('\n'));
    return;
  }
  if (name === 'help') {
    const usage = 'Usage: meu help <device|js|target>';
    if (args.length === 1 && args[0] === 'device') console.log(deviceGuide);
    else if (args.length === 1 && args[0] === 'target') console.log(formatTargetHelp('cli'));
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
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) {
    console.log(command.helpFor ? command.helpFor(positionals) : command.help);
    return;
  }
  const params = command.params(values, positionals);
  if (command === test) {
    process.exitCode = await test.run(client, params);
    return;
  }
  const response = command.run
    ? await command.run(client, params)
    : await client.requestWithServer(command.method, params, command.timeoutMs);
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

export async function runCli(args, client) {
  try {
    await execute(args, client);
  } catch (error) {
    if (args[0] === 'test') {
      console.error(error.message);
      process.exitCode = 1;
    } else {
      writeError({ code: 'INVALID_ARGUMENT', message: error.message });
    }
  }
}
