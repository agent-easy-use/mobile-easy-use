import { stripVTControlCharacters } from 'node:util';

export function printReport(report, path, durationMs, limit) {
  const tests = report.suites.flatMap(suite => suite.report?.tests ?? []);
  const failed = tests.filter(test => test.status === 'failed');
  const passed = tests.filter(test => test.status === 'passed');
  console.log(`${report.ok ? 'PASS' : 'FAIL'}  ${failed.length} failed · ${passed.length} passed · ${tests.length - passed.length - failed.length} not run`);
  const entries = [...failed, ...passed];
  for (const { status, test, errors } of entries.slice(0, limit)) {
    console.log(`  ${status === 'passed' ? '✓' : '✗'} ${stripVTControlCharacters(test).replace(/\s+/g, ' ')}`);
    for (const error of errors ?? []) console.log(`    ${error.phase}: ${stripVTControlCharacters(error.message)}`);
  }
  if (entries.length > limit) console.log(`${entries.length - limit} more tests in report.json`);
  const missing = report.suites.filter(suite => !suite.report).length;
  if (missing) console.log(`${missing} test file(s) without a test report (failed or not run)`);
  if (report.errors.length) console.log(`${report.errors.length} infrastructure error(s)`);
  console.log(`Time: ${(durationMs / 1000).toFixed(1)}s\nReport: ${path}`);
}
