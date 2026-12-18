import * as sessionHelp from '../../help/session.js';
import * as connect from './connect.js';
import * as list from './list.js';
import * as close from './close.js';

export const summary = 'Connect, list, or close app sessions.';
export const subcommands = new Map([['connect', connect], ['list', list], ['close', close]]);
export const help = `Usage: meu session <connect|list|close> [options]

A session connects MEU to one app on one device. Connect once to use the app in subsequent commands.

  connect   ${sessionHelp.connect.summary}
  list      List ready sessions and their IDs.
  close     ${sessionHelp.close.summary}

For USB or Wi-Fi setup, run meu help device. For examples, run meu session connect --help.
Already connected? Run meu session list. App commands use the only ready session;
with several ready sessions, pass --session <id> to select one.`;
