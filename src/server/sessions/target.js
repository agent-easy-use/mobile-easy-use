import { isIP } from 'node:net';

export function sessionError(code, message, options) {
  return Object.assign(new Error(message, options), { code });
}

/**
 * 校验连接目标并生成会话索引 key 和 Frida 连接地址，不探测设备或建立连接。
 * deviceId/appId 必须非空且不含首尾空白，不会自动 trim。
 * endpoint.host 仅接受 IP 地址，省略或为 null 时默认 127.0.0.1；port 必须为 1–65535 的整数。
 * 返回对象及其中的 endpoint 均被冻结；key 只包含平台、设备和 App，不包含 endpoint。
 * address 格式为 IPv4:port 或 [IPv6]:port。
 *
 * @param {Object} input
 * @param {'android'|'ios'} input.platform
 * @param {string} input.deviceId
 * @param {string} input.appId
 * @param {{host?: string, port: number}} input.endpoint
 * @returns {{platform: 'android'|'ios', deviceId: string, appId: string,
 *   key: string, endpoint: {host: string, port: number}, address: string}}
 * @throws {Error} 目标校验失败时 code 为 INVALID_TARGET，地址校验失败时为 INVALID_ENDPOINT。
 * @example
 * // 输入：
 * // { platform: 'android', deviceId: 'emulator-5556', appId: 'com.example.app', endpoint: { port: 28484 } }
 * // 输出：
 * // { platform: 'android', deviceId: 'emulator-5556', appId: 'com.example.app',
 * //   key: '["android","emulator-5556","com.example.app"]',
 * //   endpoint: { host: '127.0.0.1', port: 28484 }, address: '127.0.0.1:28484' }
 */
export function normalizeTarget({ platform, deviceId, appId, endpoint } = {}) {
  if (!['android', 'ios'].includes(platform)) {
    throw sessionError('INVALID_TARGET', 'platform must be android or ios');
  }
  for (const [name, value] of Object.entries({ deviceId, appId })) {
    if (typeof value !== 'string' || !value.trim() || value !== value.trim()) {
      throw sessionError('INVALID_TARGET', `${name} must be a canonical, non-empty identifier without surrounding whitespace`);
    }
  }
  const host = endpoint?.host ?? '127.0.0.1';
  const port = endpoint?.port;
  if (!isIP(host) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw sessionError('INVALID_ENDPOINT', 'endpoint requires an IP address and a port between 1 and 65535');
  }
  const address = isIP(host) === 6 ? `[${host}]:${port}` : `${host}:${port}`;
  return Object.freeze({
    platform, deviceId, appId,
    key: JSON.stringify([platform, deviceId, appId]),
    endpoint: Object.freeze({ host, port }), address,
  });
}
