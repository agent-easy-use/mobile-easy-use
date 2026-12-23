// Run against the final release archives, before uploading them to GitHub.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: npm run release:checksums -- <archive-directory>');
const catalogPath = new URL('./compatibility.json', import.meta.url);
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const version = (await readFile(new URL('../integration/VERSION', import.meta.url), 'utf8')).trim();
const release = catalog.releases[version];
if (!release) throw new Error(`Add the validated npm range for ${version} to compatibility.json first`);

const sums = {};
const lines = [];
for (const kind of ['android-maven', 'ios-integration']) {
  const name = `mobile-easy-use-${kind}-${version}.tar.gz`;
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(join(directory, name))) hash.update(chunk);
  sums[kind] = hash.digest('hex');
  if (release.sha256?.[kind] && release.sha256[kind] !== sums[kind]) {
    throw new Error(`Refusing to replace the recorded checksum for ${name}. Use a new release version.`);
  }
  lines.push(`${sums[kind]}  ${name}`);
}
release.sha256 = { ...release.sha256, ...sums };
await writeFile(join(directory, 'SHA256SUMS'), lines.join('\n') + '\n');
await writeFile(catalogPath, JSON.stringify(catalog, null, 2) + '\n');
