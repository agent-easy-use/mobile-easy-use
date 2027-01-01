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
) {
  if (catalog.schemaVersion !== 1) throw new Error('Unsupported MEU compatibility catalog');
  const compatible = Object.keys(catalog.releases).filter(release => {
    const { minimumMcpVersion, maximumMcpVersion } = catalog.releases[release];
    return semver.gte(version, minimumMcpVersion) && semver.lte(version, maximumMcpVersion);
  });
  const release = compatible.sort(semver.rcompare)[0];
  if (!release) throw new Error(`No compatible MEU release for npm ${version}`);
  // Older bundles were published under their native version. New bundles
  // record the npm tag that first shipped them, even as the npm range grows.
  const githubTag = catalog.releases[release].githubTag ?? `v${release}`;
  const tagVersion = semver.valid(githubTag);
  if (!tagVersion || githubTag !== `v${tagVersion}`) {
    throw new Error(`Invalid GitHub tag for release ${release}`);
  }
  function asset(kind, version) {
    const sha256 = catalog.releases[version]?.sha256?.[kind];
    if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error(`Invalid or missing SHA256 for ${kind} ${version}`);
    return { kind, version, githubTag, sha256 };
  }
  return {
    releaseVersion: release,
    android: asset('android-maven', release),
    ios: asset('ios-integration', release),
  };
}

const integrationFiles = [
  'Scripts/embed-mobile-easy-use.sh', 'MobileEasyUseRuntime.config',
  ...['iphoneos', 'iphonesimulator'].flatMap(platform => [
    `Binaries/${platform}/MobileEasyUse.dylib`,
    `Binaries/${platform}/MobileEasyUseRuntime.dylib`,
    `Binaries/${platform}/MEUTestHost.xctest/Info.plist`,
    `Binaries/${platform}/MEUTestHost.xctest/MEUTestHost`,
  ]),
];

export async function ensureArtifacts(platform) {
  const home = resolve(process.env.MEU_HOME || join(homedir(), '.meu'));
  const { releaseVersion, android, ios } = resolveRelease();
  if (platform === 'android') {
    const repositoryPath = join(home, 'android', 'maven');
    const subtree = join('com', 'agenteasyuse', 'mobile-easy-use', releaseVersion);
    const base = 'mobile-easy-use-' + releaseVersion;
    await installArtifact(android, join(repositoryPath, subtree), [base + '.aar', base + '.pom'], subtree);
    return { releaseVersion, repositoryPath };
  }
  const integrationPath = join(home, 'ios', releaseVersion, 'integration');
  await installArtifact(ios, integrationPath, integrationFiles);
  return { releaseVersion, integrationPath };
}
