import { execFile } from 'node:child_process';
import { stat, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { sourceError } from './config.js';

const run = promisify(execFile);

async function children(dir) {
  try {
    return (await readdir(dir)).map(name => join(dir, name));
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
    return [];
  }
}

// 逐个返回 Build/Products 下的构建目录，例如 Debug-iphoneos。
async function* productDirs({ derivedDataPath, projectRootPath }) {
  // 显式配置与 xcodebuild -derivedDataPath 指向同一层目录。指定后只查这里。
  if (derivedDataPath) {
    yield* await children(join(derivedDataPath, 'Build/Products'));
    return;
  }
  // 默认只查 Xcode 全局目录和项目根目录下的 DerivedData。
  // 两处都支持 Build/Products 直接位于根目录，或位于下一层项目目录。
  const roots = [join(homedir(), 'Library/Developer/Xcode/DerivedData'), join(projectRootPath, 'DerivedData')];
  for (const dir of roots) {
    for (const project of [dir, ...await children(dir)]) {
      yield* await children(join(project, 'Build/Products'));
    }
  }
}

// 批量读取 Mach-O 或 dSYM 的 arm64 UUID，统一成与 SDK 相同的小写无连字符格式。
// 返回 UUID → 本地路径。此处只读标识，后续查找目标文件时才解析调试信息。
export async function arm64Images(files) {
  if (!files.length) return new Map();
  const { stdout: ids } = await run('xcrun', ['dwarfdump', '--uuid', ...files]);
  return new Map([...ids.matchAll(/^UUID: ([\dA-F-]+) \(arm64\) (.+)$/gmi)]
    .map(([, uuid, path]) => [uuid.replaceAll('-', '').toLowerCase(), path]));
}

// 自动搜索可能遇到其他项目未完成的构建。dwarfdump 遇到无效文件会中止整批，
// 此时拆分批次，跳过无效候选。显式指定的 dSYM 仍由 arm64Images 直接报错。
async function candidateImages(files) {
  try {
    return await arm64Images(files);
  } catch (error) {
    if (error.code !== 1) throw error;
    if (files.length === 1) return new Map();
    const mid = Math.floor(files.length / 2);
    const left = await candidateImages(files.slice(0, mid));
    const right = await candidateImages(files.slice(mid));
    return new Map([...left, ...right]);
  }
}

// 指定 dsymPaths 时只在给定的符号文件中按 UUID 匹配。
async function configuredImages(paths, loaded) {
  const symbols = await arm64Images([...new Set(paths)]).catch(error => {
    throw sourceError('Could not read the configured dSYM files.', 'symbols', error);
  });
  const images = [];
  for (const [uuid, dsymPath] of symbols) {
    if (loaded.size && !loaded.has(uuid)) continue;
    const module = loaded.get(uuid)?.module ?? basename(dsymPath);
    images.push({ uuid, module, dsymPath });
  }
  if (!images.length) {
    throw sourceError('No configured dSYM matches the running app or its loaded frameworks.', 'symbols');
  }
  return images;
}

// 优先查找已有的 dSYM，所有模块都匹配后即可停止搜索。
// 先遇到的 .app 可能已缺少生成符号所需的 .o，其他目录却有同一 UUID 的 dSYM。
async function matchDsymsAndCollectApps(config, loaded) {
  const apps = [];
  for await (const dir of productDirs(config)) {
    const entries = await children(dir);
    apps.push(...entries.filter(file => file.endsWith('.app')));
    const symbols = await candidateImages(entries.filter(file => file.endsWith('.dSYM')));
    for (const [uuid, dsymPath] of symbols) {
      const image = loaded.get(uuid);
      if (image) image.dsymPath ??= dsymPath;
    }
    if ([...loaded.values()].every(image => image.dsymPath)) break;
  }
  return apps;
}

// 只检查运行时模块的包内相对路径，同名二进制文件仍需核对 UUID。
async function matchBinaries(apps, images) {
  for (const app of apps) {
    const missing = images.filter(image => !image.dsymPath && !image.binaryPath);
    if (!missing.length) break;
    const files = [];
    for (const { relativePath } of missing) {
      const file = join(app, relativePath);
      if (await stat(file).catch(() => null)) files.push(file);
    }
    const binaries = await candidateImages(files);
    for (const image of missing) {
      const binary = binaries.get(image.uuid);
      if (binary === join(app, image.relativePath)) image.binaryPath = binary;
    }
  }
}

// 一个 UUID 对应一个运行时模块。符号文件可以改名，Frida 始终使用设备上的模块名。
// 每个模块优先使用 dsymPath，缺少时才返回 binaryPath 供 dsymutil 生成符号。
export async function discoverImages(config, modules) {
  const loaded = new Map();
  for (const { uuid, path } of modules) {
    // 包内路径由设备提供，拼接到本地 .app 前排除绝对路径和目录穿越。
    if (!/^[a-f0-9]{32}$/.test(uuid) || typeof path !== 'string'
        || path.split('/').some(part => !part || part === '..' || part === '.')) {
      throw new Error('Invalid loaded iOS image');
    }
    loaded.set(uuid, { uuid, module: basename(path), relativePath: path });
  }

  if (config.dsymPaths.length) return configuredImages(config.dsymPaths, loaded);
  if (!loaded.size) throw new Error('Expected loaded iOS images or ios.debugger.dsymPaths');

  const apps = await matchDsymsAndCollectApps(config, loaded);
  const images = [...loaded.values()];
  await matchBinaries(apps, images);
  const matched = images.filter(image => image.dsymPath || image.binaryPath);
  if (matched.length) return matched;
  const location = config.derivedDataPath ? ` in ${config.derivedDataPath}` : '';
  throw sourceError(`No matching Xcode build found${location} for the running app.`, 'build');
}
