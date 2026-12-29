import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./symbols.py', import.meta.url));

// Start an offline, short-lived LLDB with no target or process attachment.
// Pass paths and source data as JSON, never as LLDB commands. A custom
// framework is scoped to this child and must be set after locating LLDB.
export async function querySymbols({ lldb }, action, params) {
  const { stdout: tool } = await run('xcrun', ['--find', 'lldb']);
  const env = { ...process.env, MEU_SCRIPT: script, MEU_REQUEST: JSON.stringify({ action, params }) };
  if (lldb.frameworkPath) env.DYLD_FRAMEWORK_PATH = lldb.frameworkPath;
  const args = ['-x', '-b', '-o', 'settings set target.preload-symbols false',
    '-o', 'settings set symbols.enable-external-lookup false'];
  for (const [name, value] of Object.entries(lldb.settings)) args.push('-o', 'settings set ' + name + ' ' + value);
  args.push('-o', 'script import os; exec(open(os.environ["MEU_SCRIPT"]).read())');
  const { stdout, stderr } = await run(tool.trim(), args, { env, maxBuffer: 128 * 1024 * 1024, timeout: 45000 });
  const output = stdout.split('\n').find(line => line.startsWith('MEU_RESULT '));
  if (!output) throw new Error(stderr.trim() || 'LLDB could not read the debug map');
  return JSON.parse(output.slice('MEU_RESULT '.length));
}
