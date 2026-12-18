import { PROTOCOL_VERSION } from '../../backend.js';

function invalid(message) {
  return Object.assign(new Error(message), { code: 'INVALID_REQUEST' });
}

export async function handleRequest(request, commands, onProgress) {
  let id = null;
  try {
    if (request === null || typeof request !== 'object' || Array.isArray(request)) {
      throw invalid('Request must be an object');
    }
    if (typeof request.id !== 'string' || !request.id.trim()) {
      throw invalid('id must be a non-empty string');
    }
    id = request.id;
    if (typeof request.method !== 'string' || !request.method.trim()) {
      throw invalid('method must be a non-empty string');
    }
    // Keep discovery and manual shutdown available across protocol versions.
    if (request.method !== 'server.info' && request.method !== 'server.stop' &&
        request.protocolVersion !== PROTOCOL_VERSION) {
      return { id, ok: false, result: null, error: {
        code: 'INCOMPATIBLE_SERVER', message: 'Incompatible MEU server. Run meu server restart.',
      } };
    }
    const params = request.params === undefined ? {} : request.params;
    if (params === null || typeof params !== 'object' || Array.isArray(params)) {
      throw invalid('params must be an object');
    }
    const handler = commands.get(request.method);
    if (!handler) {
      return { id, ok: false, result: null, error: {
        code: 'METHOD_NOT_FOUND', message: `Unknown method: ${request.method}`,
      } };
    }
    const result = await handler(params, { requestId: id, onProgress });
    return { id, ok: true, result, error: null };
  } catch (error) {
    return { id, ok: false, result: null, error: {
      code: error.code ?? 'OPERATION_FAILED', message: String(error.message ?? error),
      ...(error.devices ? { devices: error.devices } : {}),
    } };
  }
}
