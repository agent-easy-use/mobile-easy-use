import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { linkSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { params } from '../../src/cli/integrate/index.js';
import { loadSigningConfig } from '../../src/cli/integrate/android-signing.js';
import { copyEntry, withZip, writeZip } from '../../src/cli/integrate/zip.js';

function directory(t) {
  const path = mkdtempSync(join(tmpdir(), 'meu integrate '));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

function cli(...args) {
  return spawnSync(process.execPath, ['src/cli/main.js', 'integrate', ...args], { encoding: 'utf8' });
}

test('integrate exposes platform options without opening a session', () => {
  const { status, stdout } = cli('--help');
  assert.equal(status, 0);
  for (const flag of ['check', 'output', 'no-sign', 'signing-config', 'identity', 'profile']) {
    assert.ok(stdout.includes('--' + flag));
  }
});

test('integrate selects the platform, accepts existing output and protects the original', t => {
  const dir = directory(t);
  for (const ext of ['apk', 'ipa']) {
    const input = join(dir, 'my.app.' + ext);
    const output = join(dir, 'my.app-meu.' + ext);
    writeFileSync(input, '');
    assert.deepEqual(params({}, [input]), { input, output });
    assert.throws(() => params({ output: input }, [input]), /must differ/);
    writeFileSync(output, 'keep');
    assert.equal(params({}, [input]).output, output);
    const alias = join(dir, 'alias.' + ext);
    linkSync(input, alias);
    assert.throws(() => params({ output: alias }, [input]), /must differ/);
    assert.equal(readFileSync(output, 'utf8'), 'keep');
  }
});

test('integrate rejects ambiguous or conflicting signing instructions', () => {
  for (const flag of ['signing-config', 'profile', 'identity']) {
    const android = flag === 'signing-config';
    assert.throws(() => params({ [flag]: 'a' }, [android ? 'a.ipa' : 'a.apk']), /cannot be used/);
    assert.throws(() => params({ [flag]: 'a', 'no-sign': true }, ['a.apk']), /conflicts/);
  }
  for (const flag of ['--alias', '--keystore']) {
    assert.match(JSON.parse(cli('a.apk', flag, 'value').stdout).error.message, /Unknown option/);
  }
  assert.throws(() => params({}, ['a.aab']), /Usage/);
  assert.throws(() => params({}, ['a.apk', 'b.apk']), /Usage/);
});

test('packaging failure produces one JSON error and preserves previous output', t => {
  const dir = directory(t);
  const app = join(dir, 'test.ipa');
  writeFileSync(app, 'invalid archive');
  const previous = join(dir, 'test-meu.ipa');
  writeFileSync(previous, 'keep');
  const result = cli(app, '--no-sign');
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stdout).error.code, 'INTEGRATION_FAILED');
  assert.equal(readFileSync(previous, 'utf8'), 'keep');
  assert.deepEqual(readdirSync(dir).sort(), ['test-meu.ipa', 'test.ipa']);
});

test('signing config is non-interactive, resolves relative paths and keeps passwords out of errors', async t => {
  const dir = directory(t);
  const apk = join(dir, 'test.apk');
  const config = join(dir, 'keystore.properties');
  await packageWith(apk, ['AndroidManifest.xml']);
  const base = '# Android\nstoreFile=dev.jks\nkeyAlias=dev\nstorePassword=private=value\n';
  for (const [extra, expected] of [
    ['', 'Missing keyPassword'],
    ['keyPassword private', 'Expected key=value'],
  ]) {
    writeFileSync(config, base + extra);
    const result = cli(apk, '--signing-config', config);
    assert.equal(result.status, 1);
    assert.ok(JSON.parse(result.stdout).error.message.includes(expected), result.stdout);
    assert.doesNotMatch(result.stdout + result.stderr, /private=value|keyPassword private/);
  }
});

test('signing config preserves embedded equals and resolves the store relative to the file', t => {
  const dir = directory(t);
  const file = join(dir, 'keystore.properties');
  const storeFile = join(dir, 'dev.jks');
  writeFileSync(file, '\uFEFF# debug\r\nstoreFile = dev.jks\r\nkeyAlias=dev\r\nstorePassword=a=b\r\nkeyPassword=c=d');
  assert.deepEqual({ ...loadSigningConfig(file) }, {
    storeFile, keyAlias: 'dev', storePassword: 'a=b', keyPassword: 'c=d',
  });
});

test('archive copy preserves contents and storage methods across multiple lazy reads', async t => {
  const dir = directory(t);
  const source = join(dir, 'input.zip');
  const output = join(dir, 'output.zip');
  await writeZip(source, zip => {
    zip.addBuffer(Buffer.from('resource data'), 'resources.arsc', { compress: false });
    zip.addBuffer(Buffer.alloc(1024 * 1024, 42), 'classes.dex');
  });
  await withZip(source, archive => writeZip(output, zip => {
    copyEntry(zip, archive, 'resources.arsc');
    copyEntry(zip, archive, 'classes.dex', 'classes2.dex');
  }));
  await withZip(output, async archive => {
    assert.equal(archive.entries.get('resources.arsc').compressionMethod, 0);
    assert.equal(archive.entries.get('classes2.dex').compressionMethod, 8);
    assert.equal((await archive.read('resources.arsc')).toString(), 'resource data');
    assert.deepEqual(await archive.read('classes2.dex'), Buffer.alloc(1024 * 1024, 42));
  });
});

test('archive inspection rejects duplicate paths and symlinks before extraction', async t => {
  const dir = directory(t);
  for (const kind of ['duplicate', 'symlink']) {
    const file = join(dir, kind + '.zip');
    await writeZip(file, zip => {
      const data = Buffer.from('test');
      if (kind === 'duplicate') zip.addBuffer(data, 'entry');
      zip.addBuffer(data, 'entry', { mode: kind === 'symlink' ? 0o120777 : 0o100644 });
    });
    await assert.rejects(withZip(file, () => assert.fail('unexpected extraction')), /Symlink or duplicate/);
  }
});

async function packageWith(file, paths) {
  await writeZip(file, zip => {
    for (const path of paths) zip.addBuffer(Buffer.from('fixture'), path);
  });
}

test('--check reads only APK paths, requires each native ABI and creates no output', async t => {
  const dir = directory(t);
  const file = join(dir, 'app.APK');
  const host = ['AndroidManifest.xml', 'lib/x86/libhost.so', 'assets/libmobile_easy_use.so'];
  const libraries = abi => ['libmobile_easy_use.so', 'libmobile_easy_use.config.so', 'libmobile_easy_use_native.so']
    .map(name => 'lib/' + abi + '/' + name);
  await packageWith(file, host);
  assert.deepEqual(JSON.parse(cli('--check', file).stdout), { integrated: false });
  await packageWith(file, [...host, ...libraries('arm64-v8a')]);
  for (const args of [[file, '--check'], [file]]) {
    const result = cli(...args);
    assert.equal(result.status, 1);
    const { error } = JSON.parse(result.stdout);
    assert.equal(error.code, 'INCOMPLETE_INTEGRATION');
    assert.match(error.message, /lib\/x86\/libmobile_easy_use.so/);
  }
  await packageWith(file, [...host, ...libraries('x86'), ...libraries('arm64-v8a')]);
  const result = cli(file, '--check');
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), { integrated: true });
  assert.match(JSON.parse(cli(file).stdout).error.message, /already contains MEU/);
  assert.deepEqual(readdirSync(dir), ['app.APK']);
});

test('--check only counts files in the main IPA bundle, independently of signing tools', async t => {
  const dir = directory(t);
  const file = join(dir, 'app.ipa');
  const root = 'Payload/Demo.app/';
  const paths = ['Frameworks/MobileEasyUse.dylib', 'Frameworks/MobileEasyUseRuntime.dylib', 'MobileEasyUseRuntime.config',
    'PlugIns/MEUTestHost.xctest/MEUTestHost', 'PlugIns/MEUTestHost.xctest/Info.plist'];
  const host = [root + 'Info.plist', ...paths.map(name => root + 'Watch/Other.app/' + name)];
  await packageWith(file, host);
  assert.deepEqual(JSON.parse(cli(file, '--check').stdout), { integrated: false });
  await packageWith(file, [...host, root + paths[0]]);
  assert.equal(JSON.parse(cli(file, '--check').stdout).error.code, 'INCOMPLETE_INTEGRATION');
  await packageWith(file, [...host, ...paths.map(path => root + path)]);
  const result = cli(file, '--check');
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), { integrated: true });
  assert.match(JSON.parse(cli(file).stdout).error.message, /already contains MEU/);
  assert.deepEqual(readdirSync(dir), ['app.ipa']);
});

test('--check rejects signing and output options, unreadable archives and invalid package layouts', async t => {
  const dir = directory(t);
  for (const key of ['output', 'no-sign', 'identity', 'profile', 'signing-config']) {
    assert.throws(() => params({ check: true, [key]: 'x' }, ['app.apk']), /--check conflicts/);
  }
  const file = join(dir, 'invalid.ipa');
  writeFileSync(file, 'invalid');
  assert.equal(JSON.parse(cli(file, '--check').stdout).error.code, 'INTEGRATION_FAILED');
  await packageWith(file, ['Payload/A.app/Info.plist', 'Payload/B.app/Info.plist']);
  assert.equal(JSON.parse(cli(file, '--check').stdout).error.code, 'INTEGRATION_FAILED');
  const apk = join(dir, 'invalid.apk');
  await packageWith(apk, ['assets/other']);
  assert.equal(JSON.parse(cli(apk, '--check').stdout).error.code, 'INTEGRATION_FAILED');
});
