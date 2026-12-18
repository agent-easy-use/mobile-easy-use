export function sessionError(code, message, options) {
  return Object.assign(new Error(message, options), { code });
}

export function validateTarget({ platform, deviceId, appId, ...extra } = {}) {
  if (!['android', 'ios'].includes(platform)) {
    throw sessionError('INVALID_TARGET', 'platform must be android or ios');
  }
  if (Object.keys(extra).length) throw sessionError('INVALID_TARGET', 'Unknown target option: ' + Object.keys(extra)[0]);
  for (const [name, value] of Object.entries({ deviceId, appId })) {
    if (name === 'deviceId' && value === undefined) continue;
    if (typeof value !== 'string' || !value.trim() || value !== value.trim()) {
      throw sessionError('INVALID_TARGET', name + ' must be a non-empty identifier without surrounding whitespace');
    }
  }
}
