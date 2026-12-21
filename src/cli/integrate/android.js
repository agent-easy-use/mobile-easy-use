import { readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { defaultSigningConfig, loadSigningConfig, sign, verifyOriginalSigner } from './android-signing.js';
import { run } from './tools.js';
import { copyEntry, withZip, writeZip } from './zip.js';
import { readManifest } from './axml.js';

const android = 'http://schemas.android.com/apk/res/android';
const manifestName = 'AndroidManifest.xml';

function latest(directory, pattern) {
  const versions = readdirSync(directory).filter(name => pattern.test(name));
  if (!versions.length) throw new Error(`No Android SDK tools in ${directory}. Check ANDROID_HOME.`);
  return join(directory, versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1));
}

function androidTools() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(homedir(), 'Library/Android/sdk');
  const tools = latest(join(sdk, 'build-tools'), /^\d+(\.\d+)*$/);
  return {
    platform: join(latest(join(sdk, 'platforms'), /^android-\d+$/), 'android.jar'),
    signer: join(tools, 'apksigner'), align: join(tools, 'zipalign'),
    d8: join(tools, 'd8'),
  };
}

// The standalone APK supplies the final app ID, resources and business code.
// The matching MEU AAR supplies the manifest declarations, Java classes and native libraries.
// Build a new aligned APK first so external signing and local signing use the same input.
export async function integrate(options, { work, home, version }) {
  const { input, 'signing-config': path, 'no-sign': unsigned } = options;
  let config;
  if (!unsigned) config = path ? loadSigningConfig(path) : defaultSigningConfig();
  const tools = androidTools();
  // Only the implicit debug keystore needs a guard against signing with the wrong key.
  if (config && !path) verifyOriginalSigner(tools.signer, input, config);

  const repository = join(home, 'android/maven/com/agenteasyuse/mobile-easy-use');
  const library = join(repository, version, `mobile-easy-use-${version}.aar`);
  const aligned = await withZip(input, apk =>
    withZip(library, aar => buildApk(apk, aar, tools, work)));
  return config ? sign(tools.signer, aligned, config) : aligned;
}

// Only the AAR is text XML. Read the three declarations from it and leave
// every host reference in binary form, even when resource names are missing.
export function mergeManifest(host, template) {
  const xml = template.replaceAll('${applicationId}', host.package);
  const library = new DOMParser().parseFromString(xml, 'application/xml');
  function declaration(tag, keys) {
    const nodes = library.getElementsByTagName(tag);
    if (nodes.length !== 1 || keys.some(key => !nodes[0].hasAttributeNS(android, key))) {
      throw new Error(`Invalid MEU <${tag}> declaration`);
    }
    return Object.fromEntries(keys.map(key => [key, nodes[0].getAttributeNS(android, key)]));
  }
  const permission = declaration('uses-permission', ['name']);
  const instrumentation = declaration('instrumentation', ['name', 'targetPackage']);
  const provider = declaration('provider', ['name', 'authorities', 'exported']);
  if (provider.exported !== 'false') throw new Error('MEU provider must be private');
  provider.exported = false;

  for (const existing of host.providers) {
    if (existing.name === provider.name) throw new Error('APK already contains MEU');
    if (existing.authorities?.split(';').some(value => value.trim() === provider.authorities)) {
      throw new Error(`Provider authority already in use: ${provider.authorities}`);
    }
  }
  // Do not broaden an existing permission or redirect instrumentation.
  const permissions = host.permissions.filter(p => p.name === permission.name);
  if (permissions.length && permissions.every(p => p.maxSdkVersion)) {
    throw new Error(`Host restricts ${permission.name} with android:maxSdkVersion`);
  }
  const matches = host.instruments.filter(i => i.name === instrumentation.name);
  if (matches.length > 1 || (matches.length && matches[0].targetPackage !== host.package)) {
    throw new Error(`Conflicting instrumentation target for ${instrumentation.name}`);
  }
  return {
    permission: permissions.length ? undefined : permission,
    instrumentation: matches.length ? undefined : instrumentation,
    provider,
  };
}

function architectures(names, folder) {
  return new Set(names.filter(n => n.startsWith(folder) && n.endsWith('.so')).map(n => n.split('/')[1]));
}

async function buildApk(apk, aar, tools, work) {
  const document = readManifest(await apk.read(manifestName));
  const template = (await aar.read(manifestName)).toString();
  const manifest = document.insert(mergeManifest(document.host, template));
  // D8 compiles only the AAR's classes.jar. Its output is a separate DEX, so
  // the original multidex layout and class indices stay intact.
  const jar = join(work, 'classes.jar');
  writeFileSync(jar, await aar.read('classes.jar'));
  run(tools.d8, ['--min-api', '24', '--lib', tools.platform, '--output', work, jar]);

  const packed = join(work, 'package.apk');
  await writeApk(apk, aar, manifest, work, packed);
  // Align the final ZIP layout before signing. Changing offsets after signing
  // would invalidate the APK signature. Verify alignment even for --no-sign.
  const aligned = join(work, 'aligned.apk');
  run(tools.align, ['-P', '16', '4', packed, aligned]);
  run(tools.align, ['-c', '-P', '16', '4', aligned]);
  return aligned;
}

function writeApk(original, aar, manifest, work, packed) {
  const names = [...original.entries.keys()];
  if (!names.includes('classes.dex')) throw new Error('Expected a standalone APK with classes.dex');
  if (names.some(n => n.endsWith('/libmobile_easy_use.so'))) throw new Error('APK already contains MEU');
  // Match the host's native architectures. When the host has no native code,
  // include every ABI shipped in the AAR so the APK keeps broad device support.
  const abis = architectures(names, 'lib/');
  const supported = architectures([...aar.entries.keys()], 'jni/');
  for (const abi of abis) {
    if (!supported.has(abi)) throw new Error(`Unsupported native architecture: ${abi}`);
  }

  // Keep the original DEX files intact and append the runtime as the next DEX.
  return writeZip(packed, output => {
    let lastDex = 1;
    for (const name of names) {
      // Skip the old manifest and v1 signature files. Rebuilding from ZIP entries
      // also discards the v2/v3 signing block, which lives outside those entries.
      if (name === manifestName || /^META-INF\/(MANIFEST\.MF|[^/]+\.(SF|RSA|DSA|EC))$/i.test(name)) continue;
      const dex = /^classes(\d+)\.dex$/.exec(name);
      if (dex) lastDex = Math.max(lastDex, Number(dex[1]));
      copyEntry(output, original, name);
    }
    output.addBuffer(manifest, manifestName);
    output.addFile(join(work, 'classes.dex'), `classes${lastDex + 1}.dex`);
    // Map AAR jni/<abi>/ to APK lib/<abi>/. Copy the runtime, its .config.so
    // configuration file and the native debugger library together for each ABI.
    for (const name of aar.entries.keys()) {
      if (!name.startsWith('jni/') || !name.endsWith('.so')) continue;
      if (abis.size && !abis.has(name.split('/')[1])) continue;
      // Store MEU libraries uncompressed so zipalign can page-align them for
      // direct loading from the APK without changing the host's extraction policy.
      copyEntry(output, aar, name, 'lib/' + name.slice(4), { compress: false });
    }
  });
}
