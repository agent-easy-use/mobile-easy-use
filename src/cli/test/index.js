import { relative } from 'node:path';
import { buildCommand } from '../../client/commands/exec.js';
import { request } from '../../client/request.js';
import * as connect from '../session/connect.js';
import { findTestFiles } from './files.js';
import { showProgress } from './output.js';
import { isTestReport } from './report.js';

export const summary = 'Connect to an app, run test files, and close the session.';
export const options = {
  ...connect.options,
  deviceid: { type: 'string' },
  file: { type: 'string' },
  dir: { type: 'string' },
};

export const help = `Usage: meu test (--file <path> | --dir <path>) --platform <android|ios> --device <id> --app <id> --endpoint <IP:port>

Run each file's exported run function once, in one session. --dir recursively selects
*.test.js and *.test.mjs in path order, skipping node_modules and .git.
--deviceid is an alias for --device. See meu session connect --help for device setup.
Progress goes to stderr and the test summary to stdout. --no-progress hides progress.
The session returned by connect is closed at the end, including a reused session.`;

export function params(values) {
  if ((values.file === undefined) === (values.dir === undefined) || !(values.file ?? values.dir).trim()) {
    throw new Error('Specify exactly one of --file <path> or --dir <path>');
  }
  if (values.device && values.deviceid && values.device !== values.deviceid) {
    throw new Error('--device and --deviceid must identify the same device');
  }
  const target = connect.params({ ...values, device: values.device ?? values.deviceid });
  return { file: values.file, dir: values.dir, target, progress: !values['no-progress'] };
}

export async function run(port, params) {
  const files = await findTestFiles(params);
  let sessionId;
  const counts = { passed: 0, failed: 0, notRun: 0 };
  let attempted = 0;
  let fileErrors = 0;
  let closeError;
  let interrupted = false;
  function stopAfterFile() {
    interrupted = true;
    console.error('Stopping after the current file, then closing the session.');
  }
  process.on('SIGINT', stopAfterFile);
  process.on('SIGTERM', stopAfterFile);
  try {
    const connection = await connect.connectSession(port, params.target);
    if (!connection.ok) {
      console.error(connection.error.message);
      return 1;
    }
    sessionId = connection.result.sessionId;
    for (const path of files) {
      if (interrupted) break;
      attempted++;
      const file = relative(process.cwd(), path);
      if (params.progress) console.error(file);
      const command = buildCommand({ session: sessionId, script: path + '#run' });
      const response = await request(port, 'exec', command, null, params.progress ? showProgress : undefined);
      if (!response.ok || !isTestReport(response.result)) {
        const error = response.error ?? { code: 'INVALID_REPORT', message: 'Expected a nonempty MEU Test report from run()' };
        fileErrors++;
        console.error(`${file}: ${error.message}`);
        if (error.code === 'OPERATION_FAILED' || error.code === 'ENOENT' || error.code === 'INVALID_REPORT') continue;
        break;
      }
      const report = response.result;
      for (const key of Object.keys(counts)) counts[key] += report[key];
    }
  } finally {
    try {
      if (sessionId) {
        const closed = await request(port, 'session.close', { sessionId }, 60000);
        if (!closed.ok) closeError = closed.error;
      }
    } finally {
      process.off('SIGINT', stopAfterFile);
      process.off('SIGTERM', stopAfterFile);
    }
  }
  const remaining = files.length - attempted;
  if (closeError) console.error(`Failed to close session ${sessionId}: ${closeError.message}`);
  const summary = [`${counts.passed} passed`, `${counts.failed} failed`];
  if (counts.notRun) summary.push(`${counts.notRun} tests not run`);
  if (fileErrors) summary.push(`file errors: ${fileErrors}`);
  if (remaining) summary.push(`files not run: ${remaining}`);
  console.log(summary.join(', '));
  return closeError || interrupted || fileErrors || counts.failed || counts.notRun ? 1 : 0;
}
