export function log(scope, message) {
  console.error(`${new Date().toISOString()} [${scope}] ${message}`);
}
