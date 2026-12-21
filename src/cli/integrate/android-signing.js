import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { run } from './tools.js';

export function defaultSigningConfig() {
  const storeFile = join(homedir(), '.android/debug.keystore');
  if (!statSync(storeFile, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Debug keystore missing. Use --signing-config or --no-sign.');
  }
  return { storeFile, keyAlias: 'androiddebugkey', storePassword: 'android', keyPassword: 'android' };
}

export function loadSigningConfig(path) {
  const config = Object.create(null);
  const lines = readFileSync(path, 'utf8').split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    if (/^\s*([#!]|$)/.test(line)) continue;
    const separator = line.indexOf('=');
    const key = line.slice(0, separator).trim();
    if (separator < 0 || !key) throw new Error(`Expected key=value in --signing-config at line ${index + 1}`);
    // Split only at the first '=' and never include the source line in diagnostics.
    config[key] = line.slice(separator + 1).trimStart();
  }
  for (const key of ['storeFile', 'keyAlias', 'storePassword', 'keyPassword']) {
    if (!config[key]) throw new Error(`Missing ${key} in --signing-config`);
  }
  config.storeFile = resolve(dirname(path), config.storeFile);
  if (!statSync(config.storeFile, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Keystore not found: ${config.storeFile}`);
  }
  return config;
}

// Compare the original APK's signer certificate with the selected keystore entry.
// Aliases are local to a keystore and cannot identify a signer across machines.
export function verifyOriginalSigner(signer, input, config) {
  const certificate = run('keytool', [
    '-exportcert', '-keystore', config.storeFile, '-alias', config.keyAlias, '-storepass:env', 'MEU_STORE_PASSWORD',
  ], { encoding: 'buffer', env: { MEU_STORE_PASSWORD: config.storePassword } });
  const digest = createHash('sha256').update(certificate).digest('hex');
  const report = run(signer, ['verify', '--print-certs', input]);
  const signers = [...report.matchAll(/Signer #\d+ certificate SHA-256 digest: (\w+)/g)];
  if (signers.length !== 1 || signers[0][1] !== digest) {
    throw new Error('Original signer does not match the keystore. Supply the matching --signing-config.');
  }
}

export function sign(signer, aligned, config) {
  const output = join(dirname(aligned), 'signed.apk');
  // Scope credentials to this process only. Never pass passwords on the command line.
  run(signer, [
    'sign', '--ks', config.storeFile, '--ks-key-alias', config.keyAlias,
    '--ks-pass', 'env:MEU_STORE_PASSWORD', '--key-pass', 'env:MEU_KEY_PASSWORD', '--out', output, aligned,
  ], { env: { MEU_STORE_PASSWORD: config.storePassword, MEU_KEY_PASSWORD: config.keyPassword } });
  // Verify the completed APK before the CLI publishes it over an earlier build.
  run(signer, ['verify', output]);
  return output;
}
