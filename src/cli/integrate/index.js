import { statSync } from 'node:fs';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { checkApk, checkIpa } from './check.js';

export const summary = 'Add MEU to your APK or IPA.';
export const allowPositionals = true;
const string = { type: 'string' };
export const options = {
  prepare: string, output: string, 'signing-config': string, identity: string, profile: string,
  check: { type: 'boolean' }, 'no-sign': { type: 'boolean' },
};
export const help = `Usage: meu integrate <app.apk|app.ipa> [options]
       meu integrate --prepare <android|ios>

Integrate MEU into your app for runtime exploration and test automation.
By default the original signer must match.
  --check                  Check whether MEU is integrated into the app.
                           Use alone. No SDK, signing or local artifacts required.
  --prepare <android|ios>  Prepare MEU artifacts for source integration.
  --output <path>          Write or replace the output (default: <name>-meu.apk or .ipa).
  --no-sign                Leave the package for external signing.

Android (standalone APK, Android SDK and JDK)
  --signing-config <path>  Read storeFile, storePassword, keyAlias and keyPassword
                           from a UTF-8 properties file. Relative storeFile paths
                           resolve from that file's directory.
  Default signing requires the input signer to match ~/.android/debug.keystore.

iOS (signed IPA, macOS and Xcode)
  --identity <name|sha1>  Use a signing identity in Keychain.
  --profile <path>        Replace the embedded provisioning profile.
  With --no-sign, read the main app's original MEU-Entitlements.plist at the
  IPA root. Sign both MEU libraries before the main app.

Missing artifacts are downloaded automatically to MEU_HOME (default ~/.meu).`;

export function params(values, files) {
  if (values.prepare !== undefined) {
    const platform = values.prepare.toLowerCase();
    if (files.length || Object.keys(values).length !== 1 || !['android', 'ios'].includes(platform)) {
      throw new Error('Use meu integrate --prepare <android|ios> without a package or other options.');
    }
    return { prepare: platform };
  }
  const ext = extname(files[0] ?? '').toLowerCase();
  if (files.length !== 1 || !['.apk', '.ipa'].includes(ext)) throw new Error(help);
  for (const [key, value] of Object.entries(values)) {
    if (values.check && key !== 'check') throw new Error(`--check conflicts with --${key}`);
    if (typeof value === 'string' && !value.trim()) throw new Error(`Missing value for --${key}`);
    if (['signing-config', 'identity', 'profile'].includes(key)) {
      if (values['no-sign']) throw new Error(`--no-sign conflicts with --${key}`);
      const android = key === 'signing-config';
      if (android !== (ext === '.apk')) throw new Error(`--${key} cannot be used with ${ext}`);
    }
  }
  const input = resolve(files[0]);
  if (values.check) return { input, check: true };
  const output = resolve(values.output ?? input.slice(0, -4) + '-meu' + ext);
  if (extname(output).toLowerCase() !== ext) throw new Error(`Expected a ${ext} output`);
  const source = statSync(input);
  if (!source.isFile()) throw new Error(`Expected a file: ${input}`);
  const target = statSync(output, { throwIfNoEntry: false });
  if (target && source.dev === target.dev && source.ino === target.ino) {
    throw new Error('Output must differ from the input package.');
  }
  return { ...values, input, output };
}

export async function run(_, options) {
  try {
    if (options.prepare) {
      const { ensureArtifacts } = await import('./artifacts.js');
      return { ok: true, result: await ensureArtifacts(options.prepare) };
    }
    const android = options.input.toLowerCase().endsWith('.apk');
    const { withZip } = await import('./zip.js');
    return await withZip(options.input, async archive => {
      const { integrated, appPath } = android ? checkApk(archive.entries) : checkIpa(archive.entries);
      if (options.check) return { ok: true, result: { integrated } };
      if (integrated) throw new Error(`${android ? 'APK' : 'IPA'} already contains MEU`);
      const { integrate } = android ? await import('./android.js') : await import('./ios.js');
      return packageApp(options, integrate, { archive, appPath });
    });
  } catch (error) {
    const code = error.code === 'INCOMPLETE_INTEGRATION' ? error.code : 'INTEGRATION_FAILED';
    return { ok: false, error: { code, message: error.message } };
  }
}

async function packageApp(options, integrate, source) {
  const { output } = options;
  let work;
  try {
    await mkdir(dirname(output), { recursive: true });
    work = await mkdtemp(join(dirname(output), '.meu-'));
    const artifact = await integrate(options, { ...source, work });
    // Replace the previous output atomically only after packaging succeeds.
    await rename(artifact, output);
    return { ok: true, result: { output, signed: !options['no-sign'] } };
  } finally {
    if (work) await rm(work, { recursive: true, force: true });
  }
}
