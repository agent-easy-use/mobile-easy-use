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
  for (const flag of ['output', 'no-sign', 'signing-config', 'identity', 'profile']) {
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

test('signing config is non-interactive, resolves relative paths and keeps passwords out of errors', t => {
  const dir = directory(t);
  const apk = join(dir, 'test.apk');
  const config = join(dir, 'keystore.properties');
  writeFileSync(apk, '');
  const base = '# Android\nstoreFile=dev.jks\nkeyAlias=dev\nstorePassword=private=value\n';
  for (const [extra, expected] of [
    ['', 'Missing keyPassword'],
    ['keyPassword private', 'Expected key=value'],
    ['keyPassword=private', join(dir, 'dev.jks')],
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
  writeFileSync(storeFile, '');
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
