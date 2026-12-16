export function isTestReport(report) {
  if (!Array.isArray(report?.tests) || !report.tests.length || report.tests.length !== report.total) return false;
  const counts = { passed: 0, failed: 0, notRun: 0 };
  for (const test of report.tests) {
    if (!test || !Object.hasOwn(counts, test.status)) return false;
    counts[test.status]++;
  }
  return Object.keys(counts).every(key => counts[key] === report[key])
    && report.ok === (report.passed === report.total);
}
