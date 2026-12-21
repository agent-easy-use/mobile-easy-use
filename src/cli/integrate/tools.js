import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

// Keep stdout reserved for the CLI response. Signing tools must never prompt for input.
export function run(tool, args, { cwd, env, encoding = 'utf8' } = {}) {
  try {
    return execFileSync(tool, args, {
      cwd, encoding, env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    const detail = error.stderr?.toString().trim() || error.stdout?.toString().trim() || error.message;
    throw new Error(`${basename(tool)}: ${detail.slice(-1200)}`, { cause: error });
  }
}
