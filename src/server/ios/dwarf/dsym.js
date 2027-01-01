import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises';
import { localSourcePath, sourceError } from './config.js';
import { arm64Images, discoverImages } from './images.js';
import { sourceFiles } from './parser.js';

const run = promisify(execFile);
export async function dump(path, ...args) {
  const { stdout } = await run('xcrun', ['dwarfdump', '--arch=arm64', ...args, path], { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

// N_SO 可以是完整路径，也可以分成目录和文件名两条记录。
// 这里只筛选需要生成 dSYM 的模块，最终文件身份以 dSYM 中的源码路径为准。
async function hasSource(binaryPath, source, config) {
  const { stdout } = await run('xcrun', ['dsymutil', '--arch', 'arm64', '--symtab', binaryPath],
    { maxBuffer: 128 * 1024 * 1024 });
  let dir = '';
  for (const [, file] of stdout.matchAll(/\(N_SO\s*\).*?'(.*)'$/gm)) {
    if (!file || file.endsWith('/')) {
      dir = file;
      continue;
    }
    if (await localSourcePath(dir + file, config) === source) return true;
    dir = '';
  }
  return false;
}

// 优先使用找到的 dSYM，其次复用 MEU 按 UUID 缓存的符号文件。
// 两者都没有时，仅为 N_SO 记录包含目标源码的二进制生成 dSYM。
// 在缓存目录内生成临时文件，校验后再原子替换，避免并发读取半成品。
async function prepareDsym({ uuid, module, binaryPath, dsymPath }, source, config) {
  if (dsymPath) return dsymPath;
  const home = process.env.MEU_HOME || join(homedir(), '.meu');
  const dir = resolve(home, 'dsym', uuid);
  const path = join(dir, module);
  if (await stat(path).catch(() => null)) return path;
  if (!await hasSource(binaryPath, source, config)) return;

  await mkdir(dir, { recursive: true });
  const temp = await mkdtemp(join(dir, 'build-'));
  const output = join(temp, module);
  try {
    await generateDsym(binaryPath, output, uuid).catch(error => {
      throw sourceError(`Could not generate a complete dSYM for ${module}.`, 'symbols', error);
    });
    await rename(output, path);
    return path;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

async function generateDsym(binaryPath, output, uuid) {
  const { stderr } = await run('xcrun', ['dsymutil', '--arch', 'arm64', '--flat', binaryPath, '-o', output]);
  if (!(await arm64Images([output])).has(uuid)) throw new Error('Unexpected dSYM UUID for ' + binaryPath);
  // dsymutil 可能在缺失 .o 时仍以 0 退出。不能按 UUID 永久缓存残缺的符号。
  if (stderr.trim()) throw new Error('Could not generate a complete dSYM for ' + binaryPath + ': ' + stderr.trim());
}

// UUID 只能匹配模块和符号文件。遍历带行表的编译单元，用主源码路径确定归属。
// 同一文件可能编入多个模块或编译单元，仅凭文件和行号无法区分，因此要求唯一命中。
export async function resolveDsym(config, modules, sourcePath) {
  const images = await discoverImages(config, modules);
  let match;
  for (const image of images) {
    const dsymPath = await prepareDsym(image, sourcePath, config);
    if (!dsymPath) continue;
    const text = await dump(dsymPath, '--debug-info', '--recurse-depth=0');
    for (const source of sourceFiles(text)) {
      if (await localSourcePath(source, config) !== sourcePath) continue;
      if (match) throw sourceError(`Multiple matches for ${sourcePath} in the build.`, 'ambiguous');
      match = { uuid: image.uuid, module: image.module, dsymPath, source };
    }
  }
  if (!match) throw sourceError(`Could not find ${sourcePath} in the build.`, 'paths');
  return match;
}
