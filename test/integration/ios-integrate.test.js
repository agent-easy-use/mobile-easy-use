import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'plist';
import { buildPlatform, selectIdentity, validateProfile } from '../../src/cli/integrate/ios.js';

test('iOS checks team, exact or wildcard application ID, expiry and requested debug entitlement', () => {
  const original = {
    'application-identifier': 'PREFIX.org.example.app',
    'com.apple.developer.team-identifier': 'TEAM',
    'get-task-allow': true,
  };
  const profile = {
    TeamIdentifier: ['TEAM'], ExpirationDate: new Date('2100-01-01'),
    Entitlements: { 'application-identifier': 'PREFIX.org.example.*', 'get-task-allow': true },
  };
  validateProfile(profile, original);
  validateProfile({ ...profile, Entitlements: original }, original);
  assert.throws(() => validateProfile({ ...profile, ExpirationDate: new Date(0) }, original), /valid profile/);
  assert.throws(() => validateProfile({ ...profile, TeamIdentifier: ['OTHER'] }, original), /valid profile/);
  assert.throws(() => validateProfile(profile, { ...original, 'application-identifier': 'PREFIX.org.example2.app' }), /valid profile/);
  const distribution = { ...profile, Entitlements: { ...profile.Entitlements, 'get-task-allow': false } };
  assert.throws(() => validateProfile(distribution, original), /debug entitlement/);
  validateProfile(distribution, { ...original, 'get-task-allow': false });
});

test('iOS selects a unique profile-authorized identity by name or fingerprint', () => {
  const certs = [Buffer.from('first'), Buffer.from('second')];
  const [a, b] = certs.map(c => createHash('sha1').update(c).digest('hex').toUpperCase());
  const identities = `1) ${a} "Example"\n2) ${b} "Example"`;
  assert.equal(selectIdentity(a.toLowerCase(), certs, identities), a);
  assert.equal(selectIdentity('Example', [certs[1]], identities), b);
  assert.throws(() => selectIdentity('Example', certs, identities), /one matching/);
  assert.throws(() => selectIdentity(a, [certs[1]], identities), /one matching/);
});

// Opt in with a signed fixture whose original signing key is in the local Keychain.
test('iOS preserves main app entitlements for local and external signing', t => {
  const input = process.env.MEU_TEST_IPA;
  if (!input || process.platform !== 'darwin') return t.skip('Set MEU_TEST_IPA to a signed iOS fixture on macOS');
  const dir = mkdtempSync(join(tmpdir(), 'meu-ipa-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function extract(file, folder) {
    const path = join(dir, folder);
    execFileSync('ditto', ['-x', '-k', file, path]);
    const payload = join(path, 'Payload');
    return join(payload, readdirSync(payload).find(name => name.endsWith('.app')));
  }
  function entitlements(app) {
    return execFileSync('codesign', ['-d', '--entitlements', '-', '--xml', app], { stdio: ['ignore', 'pipe', 'pipe'] });
  }
  const original = entitlements(extract(input, 'original'));
  for (const mode of ['local', 'external']) {
    const output = join(dir, mode + '.ipa');
    const args = ['src/cli/main.js', 'integrate', input, '--output', output];
    if (mode === 'external') args.push('--no-sign');
    const result = JSON.parse(execFileSync(process.execPath, args));
    assert.equal(result.signed, mode === 'local');
    const app = extract(output, mode);
    const plist = join(dir, mode, 'MEU-Entitlements.plist');
    assert.ok(existsSync(join(app, 'MobileEasyUseRuntime.config')));
    if (mode === 'local') {
      assert.ok(!existsSync(plist));
      execFileSync('codesign', ['--verify', '--deep', '--strict', app]);
      assert.deepEqual(parse(entitlements(app).toString()), parse(original.toString()));
    } else {
      assert.deepEqual(readFileSync(plist), original);
      for (const path of [app, join(app, 'Frameworks/MobileEasyUse.dylib'), join(app, 'Frameworks/MobileEasyUseRuntime.dylib')]) {
        assert.ok(existsSync(path));
        assert.throws(() => execFileSync('codesign', ['-d', path], { stdio: 'pipe' }), /not signed/);
      }
    }
  }
});

function integrate(...args) {
  const stdout = execFileSync(process.execPath, ['src/cli/main.js', 'integrate', ...args], { encoding: 'utf8', stdio: 'pipe' });
  return JSON.parse(stdout);
}

test('Mach-O platform distinguishes device and simulator builds, including universal executables', () => {
  assert.equal(buildPlatform(' platform IOS\n'), 'iphoneos');
  assert.equal(buildPlatform(' platform IOSSIMULATOR\n platform IOSSIMULATOR\n'), 'iphonesimulator');
  for (const info of ['', ' platform MACOS', ' platform IOS\n platform IOSSIMULATOR']) {
    assert.throws(() => buildPlatform(info), /Mach-O/);
  }
});

test('check an app directory and reject overlapping input and output without touching the bundle', t => {
  const dir = mkdtempSync(join(tmpdir(), 'meu-app-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = join(dir, 'My App.app');
  mkdirSync(join(app, 'Frameworks'), { recursive: true });
  writeFileSync(join(app, 'Info.plist'), 'fixture');
  assert.deepEqual(integrate(app, '--check'), { integrated: false });
  const alias = join(dir, 'alias');
  symlinkSync(app, alias, 'junction');
  for (const output of [app, join(app, 'Child.app'), join(alias, 'nested', 'Child.app')]) {
    assert.throws(() => integrate(app, '--output', output), e => JSON.parse(e.stdout).error.code === 'INVALID_ARGUMENT');
  }
  assert.deepEqual(readdirSync(app).sort(), ['Frameworks', 'Info.plist']);
  writeFileSync(join(app, 'MobileEasyUseRuntime.config'), 'fixture');
  assert.throws(() => integrate(app, '--check'), e => JSON.parse(e.stdout).error.code === 'INCOMPLETE_INTEGRATION');
  for (const lib of ['MobileEasyUse', 'MobileEasyUseRuntime']) writeFileSync(join(app, 'Frameworks', lib + '.dylib'), 'fixture');
  assert.deepEqual(integrate(app, '--check'), { integrated: true });
  assert.throws(() => integrate(app), e => /already contains MEU/.test(e.stdout));
});

for (const [name, platform] of [['MEU_TEST_SIM_APP', 'iphonesimulator'], ['MEU_TEST_DEVICE_APP', 'iphoneos']]) {
  test(`integrate an Xcode ${platform} bundle and safely replace an earlier output`, t => {
    if (process.platform !== 'darwin' || !process.env[name]) return t.skip(`Set ${name} to an Xcode .app fixture`);
    const dir = mkdtempSync(join(tmpdir(), 'meu-bundle-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = join(dir, 'Original.app'), output = join(dir, 'Original-meu.app');
    execFileSync('ditto', [process.env[name], input]);
    const signature = readFileSync(join(input, '_CodeSignature/CodeResources'));
    assert.deepEqual(integrate(input), { output, signed: true });
    assert.deepEqual(integrate(input, '--output', output), { output, signed: true });
    assert.deepEqual(integrate(input, '--check'), { integrated: false });
    assert.deepEqual(integrate(output, '--check'), { integrated: true });
    assert.deepEqual(readFileSync(join(input, '_CodeSignature/CodeResources')), signature);
    for (const app of [input, output]) execFileSync('codesign', ['--verify', '--deep', '--strict', app]);
    const bridge = join(output, 'Frameworks/MobileEasyUse.dylib');
    const info = execFileSync('xcrun', ['vtool', '-show-build', bridge], { encoding: 'utf8' });
    assert.equal(buildPlatform(info), platform);
    if (platform === 'iphonesimulator') {
      assert.throws(() => integrate(input, '--identity', 'test'), e => /device build/.test(e.stdout));
      execFileSync('codesign', ['--verify', '--deep', '--strict', output]);
    }
    assert.deepEqual(readdirSync(dir).sort(), ['Original-meu.app', 'Original.app']);
  });
}
