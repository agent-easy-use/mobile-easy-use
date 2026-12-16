import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { configureSigning } from '../../skills/meu-integrate/ios/scripts/prepare-signing.mjs';
import { resolveIOSSigning } from '../../skills/meu-integrate/ios/scripts/signing.mjs';
import { createHash } from 'node:crypto';

async function readSavedSigning({ hardwareUdid }, { directory }) {
  const key = createHash('sha256').update(hardwareUdid).digest('hex');
  return JSON.parse(await readFile(join(directory, 'devices', `${key}.json`), 'utf8'));
}

test('setup saves only verified signing; failed team replacement preserves previous choice', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'meu-configure-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const target = { hardwareUdid: 'hardware', appId: 'com.example.app' };
  const options = { directory, discoverTeams: async () => [{ teamId: 'AAAAAAAAAA' }] };
  const resolve = args => resolveIOSSigning(args, options);
  const runnerPath = join(directory, 'runner');
  await mkdir(join(runnerPath, 'MEUStandaloneRunner.xcodeproj'), { recursive: true });
  await writeFile(join(runnerPath, 'MEUStandaloneRunner.xcodeproj/project.pbxproj'), 'fixture');
  const resolveDevice = async () => target.hardwareUdid;
  let fail = true;
  const build = async args => {
    assert.equal(args[args.indexOf('--runner') + 1], runnerPath);
    assert.equal(args[1], 'hardware');
    if (fail) throw new Error('No account access');
  };
  const input = { deviceId: 'core-device', appId: target.appId, runnerPath };
  await assert.rejects(configureSigning(input, { resolveDevice, resolve, build }), /No account/);
  await assert.rejects(readSavedSigning(target, options), { code: 'ENOENT' });
  fail = false;
  const verified = await configureSigning(input, { resolveDevice, resolve, build });
  assert.equal(verified.verified, true);
  fail = true;
  await assert.rejects(configureSigning({ ...input, developmentTeam: 'BBBBBBBBBB' }, { resolveDevice, resolve, build }), /No account/);
  assert.equal((await readSavedSigning(target, options)).teamId, 'AAAAAAAAAA');
  fail = false;
  await configureSigning({ ...input, developmentTeam: 'BBBBBBBBBB' }, { resolveDevice, resolve, build });
  assert.equal((await readSavedSigning(target, options)).teamId, 'BBBBBBBBBB');
});

test('skill scripts run outside the repository without npm or Host modules', async t => {
  const { cp } = await import('node:fs/promises');
  const { pathToFileURL } = await import('node:url');
  const { execFileSync } = await import('node:child_process');
  const directory = await mkdtemp(join(tmpdir(), 'meu-standalone-skill-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const scripts = join(directory, 'scripts');
  await cp('skills/meu-integrate/ios/scripts', scripts, { recursive: true });
  const entry = join(scripts, 'prepare-signing.mjs');
  assert.match(execFileSync(process.execPath, [entry, '--help'], { cwd: directory, encoding: 'utf8' }), /--runner PATH/);
  const standalone = await import(pathToFileURL(entry).href);
  const discovery = await import(pathToFileURL(join(scripts, 'signing.mjs')).href);
  const runnerPath = join(directory, 'runner');
  await mkdir(join(runnerPath, 'MEUStandaloneRunner.xcodeproj'), { recursive: true });
  await writeFile(join(runnerPath, 'MEUStandaloneRunner.xcodeproj/project.pbxproj'), 'fixture');
  const configuration = join(directory, 'signing');
  const result = await standalone.configureSigning({ deviceId: 'core-device', appId: 'com.example.app', runnerPath }, {
    resolveDevice: async () => 'hardware',
    resolve: args => discovery.resolveIOSSigning(args, { directory: configuration, discoverTeams: async () => [{ teamId: 'AAAAAAAAAA' }] }),
    build: async () => {},
  });
  assert.equal(result.verified, true);
  const consumed = await readSavedSigning({ hardwareUdid: 'hardware' }, { directory: configuration });
  assert.equal(consumed.bundleId, result.bundleId);
});
