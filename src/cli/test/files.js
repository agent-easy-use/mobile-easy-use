import { readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export async function findTestFiles({ file, dir }) {
  if (file !== undefined) {
    const path = resolve(file);
    if (!/\.m?js$/.test(path) || !(await stat(path)).isFile()) {
      throw new Error('--file must point to a .js or .mjs file');
    }
    return [path];
  }

  const files = [];
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '.git') await visit(path);
      } else if (entry.isFile() && /\.test\.m?js$/.test(entry.name)) {
        files.push(path);
      }
    }
  }
  await visit(resolve(dir));
  if (!files.length) throw new Error(`No *.test.js or *.test.mjs files found in ${dir}`);
  return files.sort();
}
