import * as drive from '../../help/drive.js';

const targetHint = `For target syntax and examples, run:
  meu help target`;

export const help = `Usage: meu drive <action> --target <target> [options]

Operate the UI in a connected app. Success returns {"ok":true}. For connection help, run:
  meu session connect --help

  click       ${drive.click.summary}
  long-press  ${drive.longPress.summary}
  input       ${drive.input.summary}
  scroll      ${drive.scroll.summary}
  wait        ${drive.wait.summary}

Open a screen and wait for it to appear (replace the IDs with your app's):
  meu drive click --target R.id.open_search
  meu drive wait --target R.id.search_panel --state visible

With multiple ready sessions, pass --session <id> from meu session list.
Use --port <port> to select the server (default: 48484).
For action help, run:
  meu drive <action> --help

${targetHint}`;

const actions = {
  click: {
    description: `${drive.click.summary} ${drive.click.result}`,
    example: '--target R.id.open_search',
  },
  'long-press': {
    description: `${drive.longPress.summary} To confirm a menu opened, wait for a control in the menu.`,
    example: '--target R.id.search_item',
  },
  input: {
    flags: ' --text <text>',
    description: `${drive.input.summary}
  --text  ${drive.input.text}`,
    example: "--target R.id.search_field --text 'hello world'",
    extra: "To clear the field: meu drive input --target R.id.search_field --text ''",
  },
  scroll: {
    flags: ' --direction <up|down|left|right>',
    description: `${drive.scroll.summary} ${drive.scroll.direction} To find a particular item, check its visibility after the swipe.`,
    example: '--target R.id.search_results --direction up',
  },
  wait: {
    flags: ' --state <exists|visible|hidden|focused|enabled> [--timeout-ms <ms>] [--interval-ms <ms>]',
    description: `${drive.wait.summary} Supply a control identifier or UI path. ${drive.wait.result}
${drive.wait.state}
  --timeout-ms   ${drive.wait.timeout} Default: ${drive.wait.defaultTimeoutMs}.
  --interval-ms  ${drive.wait.interval} Default: ${drive.wait.defaultIntervalMs}.
Both take positive integers. On expiry, check error.code for TIMEOUT.`,
    example: '--target R.id.search_panel --state visible',
  },
};

export function actionHelp(action) {
  const { flags = '', description, example, extra = '' } = actions[action];
  const command = 'meu drive ' + action;
  return `Usage: ${command} --target <target>${flags} [--session <id>] [--port <port>]

${description}
Success returns {"ok":true}.

Example: ${command} ${example}${extra ? '\n' + extra : ''}

${targetHint}`;
}
