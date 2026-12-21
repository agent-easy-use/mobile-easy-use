import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import semver from 'semver';
import { installArtifact } from './download.js';

function read(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8').trim();
}

// Resolve against the snapshot shipped with this npm package, never against
// master or the contents of MEU_HOME. Overlapping ranges prefer the newest release.
export function resolveRelease(
  catalog = JSON.parse(read('../../../distribution/compatibility.json')),
  version = JSON.parse(read('../../../package.json')).version,
  runner = read('../../server/ios/runner/version'),
) {
  if (catalog.schemaVersion !== 1) throw new Error('Unsupported MEU compatibility catalog');
  const compatible = Object.keys(catalog.releases).filter(release => {
    const { minimumMcpVersion, maximumMcpVersion } = catalog.releases[release];
    return semver.gte(version, minimumMcpVersion) && semver.lte(version, maximumMcpVersion);
  });
  const release = compatible.sort(semver.rcompare)[0];
  if (!release) throw new Error(`No compatible MEU release for npm ${version}`);
  function asset(kind, version) {
    const sha256 = catalog.releases[version]?.sha256?.[kind];
    if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error(`Invalid or missing SHA256 for ${kind} ${version}`);
    return { kind, version, sha256 };
  }
  return {
    releaseVersion: release,
    android: asset('android-maven', release),
    ios: asset('ios-integration', release),
    // Keep the Runner version in sync with the server's independent pin.
    runner: asset('ios-runner', runner),
  };
}

const integrationFiles = [
  'Scripts/embed-mobile-easy-use.sh', 'MobileEasyUseRuntime.config',
  'Binaries/iphoneos/MobileEasyUse.dylib', 'Binaries/iphoneos/MobileEasyUseRuntime.dylib',
  'Binaries/iphonesimulator/MobileEasyUse.dylib', 'Binaries/iphonesimulator/MobileEasyUseRuntime.dylib',
];
const runnerFiles = [
  'MEUStandaloneRunner.xcodeproj/project.pbxproj',
  'MEUStandaloneRunner.xcodeproj/xcshareddata/xcschemes/MEUStandaloneRunner.xcscheme',
  'MEUStandaloneRunner/MEUStandaloneRunner.swift', 'MobileEasyUseRuntime.config',
  'scripts/embed-runtime.sh', 'Binaries/iphoneos/MobileEasyUseRuntime.dylib',
  'Binaries/iphonesimulator/MobileEasyUseRuntime.dylib',
];

export async function ensureArtifacts(platform) {
  const home = resolve(process.env.MEU_HOME || join(homedir(), '.meu'));
  const { releaseVersion, android, ios, runner } = resolveRelease();
  if (platform === 'android') {
    const repositoryPath = join(home, 'android', 'maven');
    const subtree = join('com', 'agenteasyuse', 'mobile-easy-use', releaseVersion);
    const base = 'mobile-easy-use-' + releaseVersion;
    await installArtifact(android, join(repositoryPath, subtree), [base + '.aar', base + '.pom'], subtree);
    return { releaseVersion, repositoryPath };
  }
  const integrationPath = join(home, 'ios', releaseVersion, 'integration');
  const runnerPath = join(home, 'ios', runner.version, 'runner');
  await installArtifact(ios, integrationPath, integrationFiles);
  await installArtifact(runner, runnerPath, runnerFiles);
  return { releaseVersion, integrationPath, runnerPath };
}
