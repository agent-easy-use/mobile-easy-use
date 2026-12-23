import { lstatSync, realpathSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { checkApk, checkApp, checkIpa } from './check.js';

export const summary = 'Add MEU to an Android APK or iOS .app.';
export const allowPositionals = true;
const string = { type: 'string' };
export const options = {
  prepare: string, output: string, 'signing-config': string, identity: string, profile: string,
  check: { type: 'boolean' }, 'no-sign': { type: 'boolean' },
};
export const help = `Usage: meu integrate <app.apk|MyApp.app|app.ipa> [options]
       meu integrate --prepare <android|ios>

Integrate MEU into your app for runtime exploration and test automation.
Use the Xcode .app build for iOS devices and simulators.
  --check                  Check whether MEU is integrated into the app.
                           Use alone. No SDK, signing or local artifacts required.
  --prepare <android|ios>  Prepare MEU artifacts for source integration.
  --output <path>          Write or replace the output (default: <name>-meu.<ext>).
  --no-sign                Use this flag if an external tool or service will sign
                           the package. MEU skips signing.

Android (standalone APK, Android SDK and JDK)
  --signing-config <path>  Read storeFile, storePassword, keyAlias and keyPassword
                           from a UTF-8 properties file. Relative storeFile paths
                           resolve from that file's directory.
  Defaults to ~/.android/debug.keystore. Use the original key for in-place updates.

iOS (.app or signed device IPA, macOS and Xcode)
  Simulator builds use ad hoc signing. Device builds use the original identity by default.
  --identity <name|sha1>  Use a signing identity in Keychain.
  --profile <path>        Replace the embedded provisioning profile.
  With --no-sign, preserve entitlements from the original .app or the IPA's
  MEU-Entitlements.plist. Sign both MEU libraries and PlugIns/MEUTestHost.xctest
  before signing the main app.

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
  if (files.length !== 1 || !['.apk', '.app', '.ipa'].includes(ext)) throw new Error(help);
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
  if (ext === '.app') {
    if (!source.isDirectory()) throw new Error('Expected an iOS .app directory');
    validateBundleOutput(input, output);
  } else if (!source.isFile()) throw new Error(`Expected a file: ${input}`);
  const target = statSync(output, { throwIfNoEntry: false });
  if (target && source.dev === target.dev && source.ino === target.ino) {
    throw new Error('Output must differ from the input package.');
  }
  return { ...values, input, output };
}

// Staging inside the source would recursively copy it. Replacing an ancestor
// would delete the input. Resolve existing parents, including symlink aliases.
function validateBundleOutput(input, output) {
  const target = lstatSync(output, { throwIfNoEntry: false });
  if (target && (!target.isDirectory() || !lstatSync(join(output, 'Info.plist'), { throwIfNoEntry: false })?.isFile())) {
    throw new Error('Expected an app bundle at the output path');
  }
  let parent = dirname(output);
  while (!statSync(parent, { throwIfNoEntry: false })) parent = dirname(parent);
  const source = realpathSync(input);
  const dir = realpathSync(parent);
  if (dir === source || dir.startsWith(source + '/') || (target && source.startsWith(realpathSync(output) + '/'))) {
    throw new Error('Input and output app bundles must not contain one another.');
  }
}

export async function run(_, options) {
  try {
    if (options.prepare) {
      const { ensureArtifacts } = await import('./artifacts.js');
      return { ok: true, result: await ensureArtifacts(options.prepare) };
    }
    const ext = extname(options.input).toLowerCase();
    if (ext === '.app') return await processInput(options, ext, checkApp(options.input));
    const { withZip } = await import('./zip.js');
    return await withZip(options.input, archive => {
      const check = ext === '.apk' ? checkApk : checkIpa;
      return processInput(options, ext, check(archive.entries), archive);
    });
  } catch (error) {
    const code = error.code === 'INCOMPLETE_INTEGRATION' ? error.code : 'INTEGRATION_FAILED';
    return { ok: false, error: { code, message: error.message } };
  }
}

async function processInput(options, ext, { integrated, appPath }, archive) {
  if (options.check) return { ok: true, result: { integrated } };
  if (integrated) throw new Error(`${ext.slice(1).toUpperCase()} already contains MEU`);
  const { integrate } = ext === '.apk' ? await import('./android.js') : await import('./ios.js');
  const { output } = options;
  await mkdir(dirname(output), { recursive: true });
  const work = await mkdtemp(join(dirname(output), '.meu-'));
  let backupPending = false;
  try {
    const artifact = await integrate(options, { archive, appPath, work });
    // rename cannot replace a nonempty directory. Retain the previous bundle
    // until the new one is in place, including if restoring the old one fails.
    const previous = join(work, 'previous.app');
    if (ext === '.app' && lstatSync(output, { throwIfNoEntry: false })) {
      await rename(output, previous);
      backupPending = true;
    }
    try {
      await rename(artifact, output);
    } catch (error) {
      if (backupPending) await rename(previous, output);
      backupPending = false;
      throw error;
    }
    backupPending = false;
    return { ok: true, result: { output, signed: !options['no-sign'] } };
  } finally {
    if (!backupPending) await rm(work, { recursive: true, force: true });
  }
}
