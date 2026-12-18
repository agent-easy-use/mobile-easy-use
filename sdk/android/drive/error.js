// Keep the code enumerable so Frida RPC preserves it on rejected commands.
export function driveError(code, message, options) {
  return Object.assign(new Error(message, options), { code });
}
