import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'plist';
import { buildPlatform } from '../../src/cli/integrate/ios.js';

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
      for (const path of [app, join(app, 'PlugIns/MEUTestHost.xctest/MEUTestHost'),
        join(app, 'Frameworks/MobileEasyUse.dylib'), join(app, 'Frameworks/MobileEasyUseRuntime.dylib')]) {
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

test('iOS passes explicit signing materials through without validating the input signature or profile', t => {
  const input = process.env.MEU_TEST_DEVICE_APP;
  if (process.platform !== 'darwin' || !input) return t.skip('Set MEU_TEST_DEVICE_APP to a device build');
  const dir = mkdtempSync(join(tmpdir(), 'meu-sign-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = join(dir, 'Original.app');
  execFileSync('ditto', [input, app]);
  writeFileSync(join(app, 'extra.txt'), 'invalidate the resource seal');
  const profile = join(dir, 'replacement.mobileprovision');
  writeFileSync(profile, 'opaque profile fixture');
  const { output } = integrate(app, '--identity', '-', '--profile', profile);
  assert.deepEqual(readFileSync(join(output, 'embedded.mobileprovision')), readFileSync(profile));
  execFileSync('codesign', ['--verify', '--deep', '--strict', output]);
});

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
  assert.throws(() => integrate(app, '--check'), e => JSON.parse(e.stdout).error.code === 'INCOMPLETE_INTEGRATION');
  const testHost = join(app, 'PlugIns/MEUTestHost.xctest');
  mkdirSync(testHost, { recursive: true });
  for (const file of ['MEUTestHost', 'Info.plist']) writeFileSync(join(testHost, file), 'fixture');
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
    const testHost = join(output, 'PlugIns/MEUTestHost.xctest/MEUTestHost');
    assert.equal(buildPlatform(execFileSync('xcrun', ['vtool', '-show-build', testHost], { encoding: 'utf8' })), platform);
    if (platform === 'iphonesimulator') {
      assert.throws(() => integrate(input, '--identity', 'test'), e => /device build/.test(e.stdout));
      execFileSync('codesign', ['--verify', '--deep', '--strict', output]);
    }
    assert.deepEqual(readdirSync(dir).sort(), ['Original-meu.app', 'Original.app']);
  });
}
