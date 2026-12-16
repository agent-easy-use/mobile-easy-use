import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const resolve = createRequire(import.meta.url).resolve;

export const callbackSyntax = [
  'Use a synchronous ES module callback. Inline source must export it as default.',
  './hooks.js uses the default export. ./hooks.js#matches selects the named export matches.',
  'Use a .js or .mjs path starting with ./ or ../, or an absolute path.',
].join(' ');

export function javascriptHelp() {
  const guide = readFileSync(new URL('../../sdk/javascript.md', import.meta.url), 'utf8').trimEnd();
  const declarations = {
    'MEU Android': resolve('../../sdk/android/index.d.ts'),
    'MEU iOS': resolve('../../sdk/ios/index.d.ts'),
    'Frida GumJS': resolve('@types/frida-gum/index.d.ts'),
    'Android Java': resolve('frida-java-bridge/index.d.ts'),
    'iOS ObjC': resolve('frida-objc-bridge/index.d.ts'),
  };
  return { guide, declarations };
}

export function formatJavascriptHelp({ guide, declarations }) {
  const paths = Object.entries(declarations).map(([name, path]) => `- ${name}: \`${path}\``);
  return [guide, '', '## Local declaration files', '', ...paths].join('\n');
}
