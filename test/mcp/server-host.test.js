import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { handleControllerRequest } from '../../src/server/controller/index.js';

async function fixture(context) {
  const directory = await mkdtemp(join(tmpdir(), 'meu-host-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const session = { evidenceDirectory: join(directory, 'artifacts'), activeCwd: directory };
  return { session, call: (action, payload, data) => handleControllerRequest(session, { action, payload }, data) };
}

test('Host writes exact binary bytes and keeps paths inside session artifacts', async context => {
  const { session, call } = await fixture(context);
  const bytes = Buffer.from([0, 1, 128, 255]);
  const result = await call('file.write', { filePath: 'nested/output.bin' }, bytes);
  assert.deepEqual(await readFile(result.filePath), bytes);
  assert.equal(result.filePath, join(session.evidenceDirectory, 'nested/output.bin'));
  await assert.rejects(call('file.write', { filePath: '../outside.bin' }, bytes), /inside/);
  await assert.rejects(call('file.write', { filePath: 'missing.bin' }), /binary/);
});

test('Host resolves relative screenshot baselines from the caller directory', async context => {
  const { session, call } = await fixture(context);
  const bytes = PNG.sync.write(new PNG({ width: 1, height: 1 }));
  const { filePath } = await call('file.write', { filePath: 'actual.png' }, bytes);
  await writeFile(join(session.activeCwd, 'baseline.png'), bytes);
  const comparison = await call('screenshot.compare', { actualPath: filePath, baselinePath: 'baseline.png' });
  assert.equal(comparison.matches, true);
});
