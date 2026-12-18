export async function listSessions(client) {
  const response = await client.request('session.list', {});
  if (response.error?.code === 'BACKEND_UNAVAILABLE') {
    return { ...response, ok: true, result: [], error: null };
  }
  return response;
}

export function connectParams(values) {
  if (!['android', 'ios'].includes(values.platform)) throw new Error('--platform must be android or ios');
  if (!values.app?.trim()) throw new Error('--app is required');
  if (values.device !== undefined && !values.device.trim()) throw new Error('--device must not be empty');
  return {
    platform: values.platform,
    ...(values.device !== undefined ? { deviceId: values.device } : {}),
    appId: values.app,
  };
}
