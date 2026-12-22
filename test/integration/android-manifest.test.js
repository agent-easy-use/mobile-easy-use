import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { resolveRelease } from '../../src/cli/integrate/artifacts.js';
import { mergeManifest } from '../../src/cli/integrate/android.js';
import { readManifest } from '../../src/cli/integrate/axml.js';
import { withZip, writeZip } from '../../src/cli/integrate/zip.js';

const template = readFileSync('integration/android/mobile-easy-use/src/main/AndroidManifest.xml', 'utf8');
const permission = { name: 'android.permission.INTERNET' };
const instrumentation = { name: 'android.app.Instrumentation', targetPackage: 'org.example.demo' };
const provider = {
  name: 'com.agenteasyuse.mobileeasyuse.internal.MobileEasyUseInitProvider',
  authorities: 'org.example.demo.mobileeasyuse.init', exported: false,
};

function merge(overrides = {}) {
  return mergeManifest({ package: 'org.example.demo', permissions: [], instruments: [], providers: [], ...overrides }, template);
}

test('merge adds only missing declarations and resolves the package from the host', () => {
  assert.deepEqual(merge(), { permission, instrumentation, provider });
  assert.deepEqual(merge({ permissions: [permission], instruments: [instrumentation] }),
    { permission: undefined, instrumentation: undefined, provider });
});

test('reject duplicate integration, authority conflicts and restricted permissions', () => {
  assert.throws(() => merge({ providers: [provider] }), /already contains MEU/);
  const collision = { name: '.Other', authorities: 'other;org.example.demo.mobileeasyuse.init' };
  assert.throws(() => merge({ providers: [collision] }), /authority already in use/);
  assert.throws(() => merge({ permissions: [{ ...permission, maxSdkVersion: true }] }), /maxSdkVersion/);
  const wrong = { ...instrumentation, targetPackage: 'org.example.other' };
  for (const instruments of [[wrong], [instrumentation, instrumentation]]) {
    assert.throws(() => merge({ instruments }), /Conflicting instrumentation/);
  }
});

test('reject malformed chunks without looping or reading beyond the manifest', () => {
  const data = Buffer.from('030008001000000001001c0000000000', 'hex');
  assert.throws(() => readManifest(data), /binary AndroidManifest/);
  data.writeUInt32LE(256, 12);
  assert.throws(() => readManifest(data), /binary AndroidManifest/);
});

// AAPT2 is an independent reader for tests only. Its dump includes typed resource IDs.
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(homedir(), 'Library/Android/sdk');
function latest(folder, pattern, file) {
  const dir = join(sdk, folder);
  if (!existsSync(dir)) return;
  const version = readdirSync(dir).filter(n => pattern.test(n) && existsSync(join(dir, n, file)))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
  return version && join(dir, version, file);
}
const aapt = latest('build-tools', /^\d+\.\d+\.\d+$/, 'aapt2');
const platform = latest('platforms', /^android-\d+$/, 'android.jar');
const manifest = 'AndroidManifest.xml';
const dump = apk => execFileSync(aapt, ['dump', 'xmltree', '--file', manifest, apk], { encoding: 'utf8' });
function directory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'meu-manifest-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('preserve system references and native extraction policy while adding all three nodes', async t => {
  if (!aapt || !platform) return t.skip('Requires Android SDK');
  const dir = directory(t);
  const file = join(dir, manifest), input = join(dir, 'input.apk'), output = join(dir, 'output.apk');
  for (const extract of ['', 'android:extractNativeLibs="true"', 'android:extractNativeLibs="false"']) {
    writeFileSync(file, `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="org.example.demo">
      <queries><provider android:authorities="${provider.authorities}"/></queries>
      <application android:theme="@android:style/Theme.Material.Light" android:label="@android:string/ok" ${extract}/>
    </manifest>`);
    execFileSync(aapt, ['link', '-I', platform, '--manifest', file, '-o', input]);
    const doc = readManifest(await withZip(input, apk => apk.read(manifest)));
    const bytes = doc.insert(mergeManifest(doc.host, template));
    const { host } = readManifest(bytes);
    assert.equal(host.permissions[0].name, permission.name);
    assert.equal(host.instruments[0].targetPackage, host.package);
    assert.equal(host.providers[0].authorities, provider.authorities);
    assert.throws(() => mergeManifest(host, template), /already contains MEU/);
    await writeZip(output, zip => zip.addBuffer(bytes, manifest));
    const after = dump(output);
    assert.match(after, /:exported\(0x01010010\)=false/);
    for (const line of dump(input).trimEnd().split('\n')) assert.ok(after.includes(line), line);
  }
});

test('APK integration rejects a JAR-only AAR without invoking D8', async t => {
  const dir = directory(t);
  const { releaseVersion: version } = resolveRelease();
  const repo = join(dir, 'android/maven/com/agenteasyuse/mobile-easy-use', version);
  mkdirSync(repo, { recursive: true });
  mkdirSync(join(dir, 'build-tools/35.0.0'), { recursive: true });
  const base = join(repo, `mobile-easy-use-${version}`);
  writeFileSync(base + '.pom', '<project/>');
  await writeZip(base + '.aar', zip => zip.addBuffer(Buffer.from('fixture'), 'classes.jar'));
  const apk = join(dir, 'input.apk');
  await writeZip(apk, zip => zip.addBuffer(Buffer.from('fixture'), manifest));
  assert.throws(() => execFileSync(process.execPath, ['src/cli/main.js', 'integrate', apk, '--no-sign'], {
    env: { ...process.env, MEU_HOME: dir, ANDROID_HOME: dir },
  }), error => JSON.parse(error.stdout).error.message.includes('missing classes.dex'));
  assert.equal(existsSync(join(dir, 'input-meu.apk')), false);
});

test('ApiDemo keeps the original resource IDs even when resource names are collapsed', async t => {
  const fixture = 'fixtures/android/ApiDemo/app/build/outputs/apk/none/debug/app-none-debug.apk';
  if (!existsSync(fixture) || !aapt) return t.skip('Requires Android SDK and ApiDemo :app:assembleNoneDebug');
  const dir = directory(t);
  const { releaseVersion: version } = resolveRelease();
  const repo = 'integration/android/build/maven-repository';
  const aar = join(repo, 'com/agenteasyuse/mobile-easy-use', version, `mobile-easy-use-${version}.aar`);
  if (!existsSync(aar)) return t.skip('Publish the local release AAR first');
  const tools = join(dir, 'build-tools/35.0.0');
  mkdirSync(tools, { recursive: true });
  mkdirSync(join(dir, 'android'));
  symlinkSync(realpathSync(repo), join(dir, 'android/maven'), 'junction');
  symlinkSync(latest('build-tools', /^\d+\.\d+\.\d+$/, 'zipalign'), join(tools, 'zipalign'));
  const env = { ...process.env, MEU_HOME: dir, ANDROID_HOME: dir };
  const input = join(dir, 'collapsed.apk'), output = join(dir, 'integrated.apk');
  execFileSync(aapt, ['optimize', '--collapse-resource-names', '-o', input, fixture]);
  execFileSync(process.execPath, ['src/cli/main.js', 'integrate', input, '--no-sign', '--output', output], { env });
  const dex = await withZip(aar, archive => archive.read('classes.dex'));
  assert.equal(dex.subarray(0, 4).toString(), 'dex\n');
  await withZip(input, original => withZip(output, async result => {
    const files = [...original.entries.keys()].filter(name => /^classes\d*\.dex$/.test(name));
    for (const name of files) assert.deepEqual(await result.read(name), await original.read(name));
    assert.deepEqual(await result.read(`classes${files.length + 1}.dex`), dex);
  }));
  const after = dump(output);
  for (const line of dump(input).trimEnd().split('\n')) assert.ok(after.includes(line), line);
  assert.equal(after.match(/"android.permission.INTERNET" \(Raw:/g)?.length, 1);
  await withZip(output, ({ entries }) => {
    const libraries = [...entries.values()].filter(entry => entry.fileName.startsWith('lib/') && entry.fileName.includes('/libmobile_easy_use'));
    assert.ok(libraries.length > 0);
    for (const entry of libraries) assert.equal(entry.compressionMethod, 0, entry.fileName);
  });
  const resources = apk => withZip(apk, archive => archive.read('resources.arsc'));
  assert.deepEqual(await resources(output), await resources(input));
});
