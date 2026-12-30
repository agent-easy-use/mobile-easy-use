import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

// Start an offline, short-lived LLDB without attaching to a process.
export async function resolveBreakpoint(image, line) {
  const { stdout, stderr } = await run('xcrun', [
    'lldb', '-x', '-b',
    '-o', 'settings set target.preload-symbols false',
    '-o', 'settings set symbols.enable-external-lookup false',
    '-o', 'command script import ./symbols.py',
  ], {
    cwd: new URL('.', import.meta.url),
    env: { ...process.env, MEU_REQUEST: JSON.stringify({ image, line }) },
    timeout: 45000,
  });
  const output = stdout.split('\n').find(line => line.startsWith('MEU_RESULT '));
  if (!output) throw new Error(stderr.trim() || 'LLDB could not resolve debug symbols');
  const result = JSON.parse(output.slice('MEU_RESULT '.length));
  if (result.error) throw new Error(result.error);
  return result;
}
