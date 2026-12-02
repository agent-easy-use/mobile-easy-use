import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

export async function writeFileAction({ filePath }, data, session) {
  if (typeof filePath !== 'string' || !filePath) throw new Error('file.write requires a filePath');
  if (data === null || data === undefined) throw new Error('file.write requires binary data');
  const root = session.evidenceDirectory;
  filePath = resolve(root, filePath);
  const pathFromRoot = relative(root, filePath);
  if (!pathFromRoot || pathFromRoot === '..' || pathFromRoot.startsWith(`..${sep}`) || isAbsolute(pathFromRoot)) {
    throw new Error('file.write filePath must stay inside the artifact directory');
  }
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, Buffer.from(data));
  return { filePath };
}
