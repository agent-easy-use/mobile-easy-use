import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'plist';
import { run } from './tools.js';
import { withZip } from './zip.js';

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

function embed(app, identity, script) {
  // Reuse the Xcode build phase. CONFIGURATION selects the script branch only.
  run('bash', [script], { env: {
    CONFIGURATION: 'Debug', PLATFORM_NAME: 'iphoneos', TARGET_BUILD_DIR: app,
    FRAMEWORKS_FOLDER_PATH: 'Frameworks', UNLOCALIZED_RESOURCES_FOLDER_PATH: '.',
    CODE_SIGNING_ALLOWED: identity ? 'YES' : 'NO', EXPANDED_CODE_SIGN_IDENTITY: identity || '',
  } });
  if (identity) {
    run('codesign', ['--force', '--sign', identity, '--preserve-metadata=entitlements', app]);
    run('codesign', ['--verify', '--deep', '--strict', app]);
  } else {
    // External signing owns the app and the two newly embedded libraries.
    run('codesign', ['--remove-signature', app]);
    for (const name of ['MobileEasyUse.dylib', 'MobileEasyUseRuntime.dylib']) {
      run('codesign', ['--remove-signature', join(app, 'Frameworks', name)]);
    }
  }
}

export async function integrate(options, { work, home, version }) {
  if (process.platform !== 'darwin') throw new Error('IPA integration requires macOS and Xcode');
  const archive = join(work, 'archive');
  // Validate entry paths before ditto extracts the archive with executable permissions intact.
  await withZip(options.input, () => run('ditto', ['-x', '-k', options.input, archive]));
  const payload = join(archive, 'Payload');
  const apps = readdirSync(payload).filter(name => name.endsWith('.app'));
  if (apps.length !== 1) throw new Error('Expected one app in Payload');
  const app = join(payload, apps[0]);
  if (existsSync(join(app, 'MobileEasyUseRuntime.config'))) throw new Error('IPA already contains MEU');

  run('codesign', ['--verify', '--deep', '--strict', app]);
  const xml = run('codesign', ['-d', '--entitlements', '-', '--xml', app]);
  if (!xml.trim()) throw new Error('Missing main app entitlements in the original IPA.');
  let identity;
  if (options['no-sign']) {
    // Removing the signature also removes the app's entitlements. Keep the exact
    // original plist outside Payload for the external signer, never in the app.
    writeFileSync(join(archive, 'MEU-Entitlements.plist'), xml, { flag: 'wx' });
  } else {
    identity = signingIdentity(app, work, options, parse(xml));
  }
  embed(app, identity, join(home, 'ios', version, 'integration/Scripts/embed-mobile-easy-use.sh'));
  const output = join(work, 'package.ipa');
  run('ditto', ['-c', '-k', '--norsrc', archive, output]);
  return output;
}
