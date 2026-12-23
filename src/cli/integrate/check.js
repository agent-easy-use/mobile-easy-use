import { lstatSync } from 'node:fs';
import { join } from 'node:path';

const androidFiles = [
  'libmobile_easy_use.so',
  'libmobile_easy_use.config.so',
  'libmobile_easy_use_native.so',
];
const iosFiles = [
  'Frameworks/MobileEasyUse.dylib',
  'Frameworks/MobileEasyUseRuntime.dylib',
  'MobileEasyUseRuntime.config',
  'PlugIns/MEUTestHost.xctest/Info.plist',
  'PlugIns/MEUTestHost.xctest/MEUTestHost',
];

// Only inspect file paths. A partial installation is unsafe to reuse or overwrite.
function complete(expected, has) {
  if (!expected.some(has)) return false;
  const missing = expected.filter(path => !has(path));
  if (missing.length) {
    const error = new Error(`Incomplete MEU integration. Missing: ${missing.join(', ')}`);
    error.code = 'INCOMPLETE_INTEGRATION';
    throw error;
  }
  return true;
}

export function checkApk(entries) {
  if (!entries.has('AndroidManifest.xml')) throw new Error('Expected AndroidManifest.xml in APK');
  // Every ABI with native libraries must have its own complete MEU set.
  const directories = new Set();
  for (const name of entries.keys()) {
    const match = /^(lib\/[^/]+\/)[^/]+\.so$/.exec(name);
    if (match) directories.add(match[1]);
  }
  const expected = [...directories].flatMap(dir => androidFiles.map(file => dir + file));
  return { integrated: complete(expected, path => entries.has(path)) };
}

export function checkIpa(entries) {
  // Ignore extensions, nested watch apps and files outside the main bundle.
  const apps = new Set();
  for (const name of entries.keys()) {
    const match = /^(Payload\/[^/]+\.app)\//.exec(name);
    if (match) apps.add(match[1]);
  }
  const [appPath] = apps;
  if (apps.size !== 1 || !entries.has(appPath + '/Info.plist')) {
    throw new Error('Expected one app with Info.plist in Payload');
  }
  const expected = iosFiles.map(file => appPath + '/' + file);
  return { appPath, integrated: complete(expected, path => entries.has(path)) };
}

export function checkApp(input) {
  const has = path => lstatSync(join(input, path), { throwIfNoEntry: false })?.isFile();
  if (!has('Info.plist')) throw new Error('Expected Info.plist in the app bundle');
  return { integrated: complete(iosFiles, has) };
}
