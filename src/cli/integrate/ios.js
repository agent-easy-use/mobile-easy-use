import { createHash } from 'node:crypto';
import { copyFileSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'plist';
import { ensureArtifacts } from './artifacts.js';
import { run } from './tools.js';

// Keychain lists signing identities by the SHA-1 fingerprint of the leaf certificate.
function fingerprint(certificate) {
  return createHash('sha1').update(certificate).digest('hex').toUpperCase();
}

export function validateProfile(profile, entitlements) {
  const team = entitlements['com.apple.developer.team-identifier'];
  const id = entitlements['application-identifier'];
  const pattern = profile.Entitlements['application-identifier'];
  const matches = pattern.endsWith('*') ? id.startsWith(pattern.slice(0, -1)) : id === pattern;
  if (profile.ExpirationDate <= new Date() || !profile.TeamIdentifier.includes(team) || !matches) {
    throw new Error('Expected a valid profile for the original team and app. Use --profile.');
  }
  if (entitlements['get-task-allow'] && !profile.Entitlements['get-task-allow']) {
    throw new Error('The profile does not allow the original app’s debug entitlement.');
  }
}

function signingIdentity(app, work, options, entitlements) {
  const path = join(app, 'embedded.mobileprovision');
  if (options.profile) copyFileSync(options.profile, path);
  const profile = parse(run('security', ['cms', '-D', '-i', path]));
  validateProfile(profile, entitlements);

  let requested = options.identity;
  if (!requested) {
    run('codesign', ['-d', '--extract-certificates', app], { cwd: work });
    requested = fingerprint(readFileSync(join(work, 'codesign0')));
  }
  const identities = run('security', ['find-identity', '-v', '-p', 'codesigning']);
  return selectIdentity(requested, profile.DeveloperCertificates, identities);
}

// Certificate names can repeat. Only identities authorized by this profile count.
export function selectIdentity(requested, certificates, identities) {
  const permitted = new Set(certificates.map(fingerprint));
  const matches = new Set();
  for (const [, digest, name] of identities.matchAll(/([0-9A-F]{40}) "(.+)"/g)) {
    if (!permitted.has(digest)) continue;
    if (digest === requested.toUpperCase() || name === requested) matches.add(digest);
  }
  if (matches.size !== 1) throw new Error('Expected one matching Keychain identity. Check --identity and --profile.');
  return matches.values().next().value;
}

function embed(app, platform, identity, script) {
  // Reuse the Xcode build phase. CONFIGURATION selects the script branch only.
  run('bash', [script], { env: {
    CONFIGURATION: 'Debug', PLATFORM_NAME: platform, TARGET_BUILD_DIR: app,
    FRAMEWORKS_FOLDER_PATH: 'Frameworks', UNLOCALIZED_RESOURCES_FOLDER_PATH: '.',
    CODE_SIGNING_ALLOWED: identity ? 'YES' : 'NO', EXPANDED_CODE_SIGN_IDENTITY: identity || '',
  } });
  if (identity) {
    run('codesign', ['--force', '--sign', identity, '--preserve-metadata=entitlements', app]);
    run('codesign', ['--verify', '--deep', '--strict', app]);
  } else {
    // The external signer signs the nested code before the app.
    run('codesign', ['--remove-signature', app]);
    run('codesign', ['--remove-signature', join(app, 'PlugIns/MEUTestHost.xctest/MEUTestHost')]);
    for (const name of ['MobileEasyUse.dylib', 'MobileEasyUseRuntime.dylib']) {
      run('codesign', ['--remove-signature', join(app, 'Frameworks', name)]);
    }
  }
}

// CPU architecture alone is ambiguous on Apple silicon. All slices must
// target the same platform before we can select the MEU libraries and XCTest bundle.
export function buildPlatform(buildInfo) {
  const platforms = new Set(Array.from(buildInfo.matchAll(/^\s*platform\s+(\S+)/gm), match => match[1]));
  if (platforms.size === 1) {
    if (platforms.has('IOS')) return 'iphoneos';
    if (platforms.has('IOSSIMULATOR')) return 'iphonesimulator';
  }
  throw new Error('Expected a Mach-O executable built for iOS or the iOS Simulator');
}

function appPlatform(app) {
  const executable = run('plutil', ['-extract', 'CFBundleExecutable', 'raw', join(app, 'Info.plist')]).trim();
  if (!executable || executable.includes('/') || !lstatSync(join(app, executable)).isFile()) {
    throw new Error('Invalid CFBundleExecutable in app bundle');
  }
  return buildPlatform(run('xcrun', ['vtool', '-show-build', join(app, executable)]));
}

export async function integrate(options, { appPath, work }) {
  if (process.platform !== 'darwin') throw new Error('iOS integration requires macOS and Xcode');
  const archive = join(work, 'archive');
  const app = appPath ? join(archive, appPath) : join(work, 'package.app');
  if (appPath) {
    run('ditto', ['-x', '-k', options.input, archive]);
  } else {
    run('ditto', [realpathSync(options.input), app]);
  }
  // Never write through a copied link into the original bundle.
  for (const path of ['PlugIns', 'Frameworks', '_CodeSignature', 'embedded.mobileprovision', 'MobileEasyUseRuntime.config',
    'Frameworks/MobileEasyUse.dylib', 'Frameworks/MobileEasyUseRuntime.dylib']) {
    if (lstatSync(join(app, path), { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error(`Unexpected symlink in app bundle: ${path}`);
    }
  }
  if (lstatSync(join(app, 'PlugIns/MEUTestHost.xctest'), { throwIfNoEntry: false })) {
    throw new Error('App already contains a MEUTestHost.xctest bundle');
  }

  const platform = appPlatform(app);
  let identity;
  if (platform === 'iphonesimulator') {
    if (options.identity || options.profile) throw new Error('--identity and --profile require a device build');
    if (!options['no-sign']) identity = '-';
  } else {
    run('codesign', ['--verify', '--deep', '--strict', app]);
    const xml = run('codesign', ['-d', '--entitlements', '-', '--xml', app]);
    if (!xml.trim()) throw new Error('Missing main app entitlements in the original iOS app.');
    if (options['no-sign']) {
      // External signers can read the original .app directly. For IPA handoff,
      // keep the original plist outside Payload before stripping the signature.
      if (appPath) writeFileSync(join(archive, 'MEU-Entitlements.plist'), xml, { flag: 'wx' });
    } else {
      identity = signingIdentity(app, work, options, parse(xml));
    }
  }

  const { integrationPath } = await ensureArtifacts('ios');
  embed(app, platform, identity, join(integrationPath, 'Scripts/embed-mobile-easy-use.sh'));
  if (!appPath) return app;
  const output = join(work, 'package.ipa');
  run('ditto', ['-c', '-k', '--norsrc', archive, output]);
  return output;
}
