const androidFiles = [
  'libmobile_easy_use.so',
  'libmobile_easy_use.config.so',
  'libmobile_easy_use_native.so',
];
const iosFiles = [
  'Frameworks/MobileEasyUse.dylib',
  'Frameworks/MobileEasyUseRuntime.dylib',
  'MobileEasyUseRuntime.config',
];

// Only inspect ZIP paths. A partial installation is unsafe to reuse or overwrite.
function complete(entries, expected) {
  if (!expected.some(path => entries.has(path))) return false;
  const missing = expected.filter(path => !entries.has(path));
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
  return { integrated: complete(entries, expected) };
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
  return { appPath, integrated: complete(entries, expected) };
}
