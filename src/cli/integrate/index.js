import { statSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';

export const summary = 'Add MEU to your APK or IPA.';
export const allowPositionals = true;
const string = { type: 'string' };
export const options = {
  output: string, 'signing-config': string, identity: string, profile: string,
  'no-sign': { type: 'boolean' },
};
export const help = `Usage: meu integrate <app.apk|app.ipa> [options]

Integrate MEU into your app for runtime exploration and test automation.
By default the original signer must match.
  --output <path>       Write or replace the output (default: <name>-meu.apk or .ipa).
  --no-sign             Leave the package for external signing.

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

Requires local MEU integration artifacts under MEU_HOME (default ~/.meu).`;

export function params(values, files) {
  const ext = extname(files[0] ?? '').toLowerCase();
  if (files.length !== 1 || !['.apk', '.ipa'].includes(ext)) throw new Error(help);
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'string' && !value.trim()) throw new Error(`Missing value for --${key}`);
    if (['signing-config', 'identity', 'profile'].includes(key)) {
      if (values['no-sign']) throw new Error(`--no-sign conflicts with --${key}`);
      const android = key === 'signing-config';
      if (android !== (ext === '.apk')) throw new Error(`--${key} cannot be used with ${ext}`);
    }
  }
  const input = resolve(files[0]);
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
  const { input, output } = options;
  let work;
  try {
    // Load archive and XML libraries only for the selected packaging command.
    const { integrate } = input.toLowerCase().endsWith('.apk')
      ? await import('./android.js')
      : await import('./ios.js');
    const home = resolve(process.env.MEU_HOME || join(homedir(), '.meu'));
    const version = await readFile(new URL('../../../integration/VERSION', import.meta.url), 'utf8');
    await mkdir(dirname(output), { recursive: true });
    work = await mkdtemp(join(dirname(output), '.meu-'));
    const artifact = await integrate(options, { work, home, version: version.trim() });
    // Replace the previous output atomically only after packaging succeeds.
    await rename(artifact, output);
    return { ok: true, result: { output, signed: !options['no-sign'] } };
  } catch (error) {
    return { ok: false, error: { code: 'INTEGRATION_FAILED', message: error.message } };
  } finally {
    if (work) await rm(work, { recursive: true, force: true });
  }
}
