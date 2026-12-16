import { clearLine, cursorTo } from 'node:readline';
import { stripVTControlCharacters } from 'node:util';

// A status line can be replaced on a terminal. Pipes receive ordinary lines.
export function createOutput(stream, { color = false } = {}) {
  const interactive = Boolean(stream.isTTY && process.env.TERM !== 'dumb');
  const useColor = color && interactive && process.env.NO_COLOR === undefined;
  let hasStatus = false;

  function clear() {
    if (!hasStatus) return;
    cursorTo(stream, 0);
    clearLine(stream, 0);
    hasStatus = false;
  }

  function line(text) {
    clear();
    stream.write(text + '\n');
  }

  function status(text) {
    // Long status messages may wrap across rows that clearLine cannot erase.
    if (!interactive || Buffer.byteLength(text) >= stream.columns) return line(text);
    clear();
    stream.write(text);
    hasStatus = true;
  }

  function style(text, code) {
    const plain = stripVTControlCharacters(text);
    return useColor ? `\x1b[${code}m${plain}\x1b[0m` : plain;
  }

  return { line, status, clear, style };
}
