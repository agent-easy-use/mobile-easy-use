import * as connect from './connect.js';
import * as list from './list.js';
import * as close from './close.js';

export const subcommands = new Map([['connect', connect], ['list', list], ['close', close]]);
export const help = 'Usage: meu session <connect|list|close> [options]';
