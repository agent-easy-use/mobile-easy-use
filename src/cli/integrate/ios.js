import { createHash } from 'node:crypto';
import { copyFileSync, lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureArtifacts } from './artifacts.js';
import { run } from './tools.js';

function signingIdentity(app, platform, work, options) {
  if (platform === 'iphonesimulator') {
    if (options.identity || options.profile) throw new Error('--identity and --profile require a device build');
    return '-';
  }
  if (options.profile) copyFileSync(options.profile, join(app, 'embedded.mobileprovision'));
  if (options.identity) return options.identity;

  // codesign accepts the SHA-1 fingerprint of the original leaf certificate.
  run('codesign', ['-d', '--extract-certificates', app], { cwd: work });
  return createHash('sha1').update(readFileSync(join(work, 'codesign0'))).digest('hex').toUpperCase();
}

function embed(app, platform, identity, script) {
  // Reuse the Xcode build phase. CONFIGURATION selects the script branch only.
  run('bash', [script], { env: {
    CONFIGURATION: 'Debug', PLATFORM_NAME: platform, TARGET_BUILD_DIR: app,
    FRAMEWORKS_FOLDER_PATH: 'Frameworks', UNLOCALIZED_RESOURCES_FOLDER_PATH: '.',
    CODE_SIGNING_ALLOWED: identity ? 'YES' : 'NO', EXPANDED_CODE_SIGN_IDENTITY: identity || '',
  } });
}

function signApp(app, identity) {
  if (identity) {
    run('codesign', ['--force', '--sign', identity, '--preserve-metadata=entitlements', app]);
    return;
  }
  // Leave the app, XCTest bundle and both libraries for the external signer.
  run('codesign', ['--remove-signature', app]);
  run('codesign', ['--remove-signature', join(app, 'PlugIns/MEUTestHost.xctest/MEUTestHost')]);
  for (const name of ['MobileEasyUse.dylib', 'MobileEasyUseRuntime.dylib']) {
    run('codesign', ['--remove-signature', join(app, 'Frameworks', name)]);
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
  const identity = options['no-sign'] ? null : signingIdentity(app, platform, work, options);
  if (!identity && appPath && platform === 'iphoneos') {
    // External signers can read a standalone .app directly. Save the IPA's entitlements before stripping.
    const xml = run('codesign', ['-d', '--entitlements', '-', '--xml', app]);
    if (!xml.trim()) throw new Error('Missing main app entitlements in the original iOS app.');
    writeFileSync(join(archive, 'MEU-Entitlements.plist'), xml, { flag: 'wx' });
  }

  const { integrationPath } = await ensureArtifacts('ios');
  embed(app, platform, identity, join(integrationPath, 'Scripts/embed-mobile-easy-use.sh'));
  signApp(app, identity);

  if (!appPath) return app;
  const output = join(work, 'package.ipa');
  run('ditto', ['-c', '-k', '--norsrc', archive, output]);
  return output;
}
