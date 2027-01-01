import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, symlinkSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { resolveRelease } from '../../src/cli/integrate/artifacts.js';
import { writeZip } from '../../src/cli/integrate/zip.js';

const artifactFiles = {
  'android-maven': [
    'com/agenteasyuse/mobile-easy-use/1.0.0/mobile-easy-use-1.0.0.aar',
    'com/agenteasyuse/mobile-easy-use/1.0.0/mobile-easy-use-1.0.0.pom',
  ],
  'ios-integration': [
    'Binaries/iphoneos/MobileEasyUse.dylib', 'Binaries/iphoneos/MobileEasyUseRuntime.dylib',
    'Binaries/iphonesimulator/MobileEasyUse.dylib', 'Binaries/iphonesimulator/MobileEasyUseRuntime.dylib',
    'Binaries/iphoneos/MEUTestHost.xctest/MEUTestHost', 'Binaries/iphoneos/MEUTestHost.xctest/Info.plist',
    'Binaries/iphonesimulator/MEUTestHost.xctest/MEUTestHost', 'Binaries/iphonesimulator/MEUTestHost.xctest/Info.plist',
    'Scripts/embed-mobile-easy-use.sh', 'MobileEasyUseRuntime.config',
  ],
};

const sums = Object.fromEntries(Object.keys(artifactFiles).map(kind => [kind, 'a'.repeat(64)]));
const range = { minimumMcpVersion: '1.0.0', maximumMcpVersion: '1.2.0', sha256: sums };

test('select the newest compatible release by semver', () => {
  const catalog = { schemaVersion: 1, latestReleaseVersion: '2.0.0', releases: {
    '1.10.0': range, '1.9.0': range, '2.0.0': { ...range, minimumMcpVersion: '2.0.0', maximumMcpVersion: '2.2.0' },
  } };
  for (const version of ['1.0.0', '1.2.0']) {
    const result = resolveRelease(catalog, version);
    assert.equal(result.releaseVersion, '1.10.0');
  }
  assert.throws(() => resolveRelease(catalog, '1.3.0'), /No compatible/);
  catalog.releases['1.10.0'] = { ...range, sha256: {} };
  assert.throws(() => resolveRelease(catalog, '1.2.0'), /SHA256 for android-maven/);
});

// Run the real CLI against a private copy of its bundled catalog and tiny tarballs.
function fixture(t, failure, githubTag) {
  const dir = mkdtempSync(join(tmpdir(), 'meu-artifacts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cache = join(dir, 'cache');
  const requests = join(dir, 'requests.jsonl');
  cpSync('src', join(dir, 'src'), { recursive: true });
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'), 'junction');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module', version: '1.2.0' }));
  const sha256 = {};
  for (const [kind, paths] of Object.entries(artifactFiles)) {
    const source = join(dir, kind);
    for (const relative of paths) {
      if (failure === 'incomplete' && relative.endsWith('.pom')) continue;
      const file = join(source, relative);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, 'artifact fixture');
    }
    const archive = join(dir, `mobile-easy-use-${kind}-1.0.0.tar.gz`);
    execFileSync('tar', ['-czf', archive, '-C', source, '.']);
    sha256[kind] = createHash('sha256').update(readFileSync(archive)).digest('hex');
  }
  mkdirSync(join(dir, 'distribution'));
  writeFileSync(join(dir, 'distribution/compatibility.json'), JSON.stringify({
    schemaVersion: 1, releases: { '1.0.0': { ...range, githubTag, sha256 }, '0.9.0': range },
  }));
  writeFileSync(requests, '');
  writeFileSync(join(dir, 'fetch.mjs'), `
import { appendFileSync, readFileSync } from 'node:fs';
const prefix = 'https://github.com/agent-easy-use/mobile-easy-use/releases/download/${githubTag ?? "v1.0.0"}/';
globalThis.fetch = async url => {
  appendFileSync('requests.jsonl', url + '\\n');
  if (!url.startsWith(prefix)) throw new Error('Unexpected URL ' + url);
  const failure = process.env.TEST_FAILURE;
  if (failure === 'missing') return new Response(null, { status: 404 });
  if (failure === 'interrupted') return new Response(new ReadableStream({ start(c) { c.error(new Error('interrupted')); } }));
  const bytes = readFileSync(url.slice(prefix.length));
  if (failure === 'tty') {
    Object.defineProperty(process.stderr, 'isTTY', { value: true });
    Object.defineProperty(process.stderr, 'columns', { value: 100 });
    process.env.TERM = 'xterm';
    return new Response(bytes, { headers: { 'Content-Length': String(bytes.length) } });
  }
  return new Response(failure === 'corrupt' ? 'corrupt' : bytes);
};`);
  return {
    dir, cache,
    run: (...args) => spawnSync(process.execPath, ['--import', './fetch.mjs', 'src/cli/main.js', 'integrate', ...args], {
      cwd: dir, encoding: 'utf8', timeout: 15000,
      env: { ...process.env, MEU_HOME: cache, TEST_FAILURE: failure || '' },
    }),
    requests: () => readFileSync(requests, 'utf8').split('\n').filter(Boolean).map(url => basename(url)),
  };
}

test('prepare uses the original npm tag and the native version in archive filenames', t => {
  const { run, requests } = fixture(t, undefined, 'v1.1.0');
  for (const platform of ['android', 'ios']) {
    const result = run('--prepare', platform);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(JSON.parse(result.stdout).releaseVersion, '1.0.0');
  }
  assert.deepEqual(requests(), [
    'mobile-easy-use-android-maven-1.0.0.tar.gz',
    'mobile-easy-use-ios-integration-1.0.0.tar.gz',
  ]);
});

test('prepare downloads only missing archives, repairs partial caches and stays offline on reuse', t => {
  const { cache, run, requests } = fixture(t);
  const repo = join(cache, 'android/maven');
  const legacy = join(repo, 'com/agenteasyuse/mobile-easy-use/0.9.0');
  mkdirSync(legacy, { recursive: true });
  for (const ext of ['aar', 'pom']) writeFileSync(join(legacy, 'mobile-easy-use-0.9.0.' + ext), 'old');
  const android = run('--prepare', 'android');
  assert.equal(android.status, 0, android.stdout + android.stderr);
  assert.match(android.stderr, /Downloading android-maven/);
  assert.deepEqual(JSON.parse(android.stdout), { releaseVersion: '1.0.0', repositoryPath: repo });
  assert.equal(readdirSync(legacy).length, 2);
  assert.deepEqual(requests(), ['mobile-easy-use-android-maven-1.0.0.tar.gz']);
  const ios = run('--prepare', 'iOS');
  assert.equal(ios.status, 0, ios.stdout + ios.stderr);
  const integrationPath = join(cache, 'ios/1.0.0/integration');
  assert.deepEqual(JSON.parse(ios.stdout), { releaseVersion: '1.0.0', integrationPath });
  assert.equal(readFileSync(join(integrationPath, 'Scripts/embed-mobile-easy-use.sh'), 'utf8'), 'artifact fixture');
  assert.deepEqual(requests().slice(1), ['mobile-easy-use-ios-integration-1.0.0.tar.gz']);
  for (const platform of ['android', 'ios']) {
    const cached = run('--prepare', platform);
    assert.equal(cached.status, 0);
    assert.equal(cached.stderr, '');
  }
  assert.equal(requests().length, 2);
  const host = join(integrationPath, 'Binaries/iphonesimulator/MEUTestHost.xctest/MEUTestHost');
  rmSync(host);
  assert.equal(run('--prepare', 'ios').status, 0);
  assert.ok(existsSync(host));
  assert.deepEqual(requests().slice(2), ['mobile-easy-use-ios-integration-1.0.0.tar.gz']);
  assert.ok(!existsSync(join(cache, 'downloads')));
  assert.ok(!readdirSync(cache, { recursive: true }).some(s => /\.meu-|\.tar\.gz/.test(s)));
});

test('interactive progress reports transferred bytes on stderr and keeps stdout machine-readable', t => {
  const { run } = fixture(t, 'tty');
  const result = run('--prepare', 'android');
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /MB .* MB \(100%\)/);
  assert.equal(JSON.parse(result.stdout).releaseVersion, '1.0.0');
});

test('check needs no catalog and prepare accepts only a platform', async t => {
  const { dir, run, requests } = fixture(t);
  rmSync(join(dir, 'distribution/compatibility.json'));
  const apk = join(dir, 'app.apk');
  await writeZip(apk, zip => zip.addBuffer(Buffer.from('fixture'), 'AndroidManifest.xml'));
  assert.deepEqual(JSON.parse(run(apk, '--check').stdout), { integrated: false });
  for (const args of [['windows'], ['ios', '--check'], ['android', apk], ['ios', '--output', apk], ['ios', '--release', '1.0.0']]) {
    assert.equal(JSON.parse(run('--prepare', ...args).stdout).error.code, 'INVALID_ARGUMENT');
  }
  assert.deepEqual(requests(), []);
});

for (const [failure, message] of Object.entries({
  corrupt: /Checksum mismatch/, missing: /Download failed \(404/, incomplete: /Incomplete archive/, interrupted: /interrupted/,
})) {
  test(`failed preparation cleans up and preserves existing files: ${failure}`, t => {
    const { cache, run } = fixture(t, failure);
    const aar = join(cache, 'android/maven', artifactFiles['android-maven'][0]);
    mkdirSync(dirname(aar), { recursive: true });
    writeFileSync(aar, 'existing');
    const result = run('--prepare', 'android');
    assert.equal(result.status, 1);
    assert.match(JSON.parse(result.stdout).error.message, message);
    assert.equal(readFileSync(aar, 'utf8'), 'existing');
    assert.deepEqual(readdirSync(dirname(dirname(aar))), ['1.0.0']);
  });
}

test('npm tarball carries the compatibility snapshot without iOS integration files', () => {
  const npm = process.env.npm_execpath ? [process.execPath, process.env.npm_execpath] : ['npm'];
  const [pkg] = JSON.parse(execFileSync(npm[0], [...npm.slice(1), 'pack', '--ignore-scripts', '--dry-run', '--json'], { encoding: 'utf8' }));
  const paths = new Set(pkg.files.map(file => file.path));
  assert.deepEqual([...paths].filter(path => path.startsWith('sdk/dist/')).sort(), [
    'sdk/dist/android.js', 'sdk/dist/ios.js',
  ]);
  assert.ok(paths.has('distribution/compatibility.json'));
  assert.ok(![...paths].some(path => path.startsWith('integration/')));
  assert.ok(resolveRelease().releaseVersion);
});
