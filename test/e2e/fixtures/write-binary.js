import { requestController } from '../../../sdk/common/controller.js';

export default async function() {
  const { ok, responsePayload } = await requestController('file.write', {
    filePath: 'binary/roundtrip.bin',
    blob: new Uint8Array([0, 1, 128, 255]).buffer,
  });
  if (!ok) throw new Error(responsePayload.error.message);
  return responsePayload.filePath;
}
