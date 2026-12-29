import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { readdir, stat } from 'node:fs/promises';
import { units } from './parser.js';

const run = promisify(execFile);
export async function dump(path, ...args) {
  const { stdout } = await run('xcrun', ['dwarfdump', ...args, path], { maxBuffer: 64 * 1024 * 1024 });
  return stdout;
}

export async function compileUnits(path) {
  return units(await dump(path, '--arch=arm64', '--debug-info', '--recurse-depth=0'));
}

async function children(dir) {
  try {
    return (await readdir(dir)).map(name => join(dir, name));
  } catch (error) {
    if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
    return [];
  }
}

// 逐个返回 Build/Products 下的构建目录，例如 Debug-iphoneos。
// 调用方找到全部模块后即可停止遍历，避免扫描其他项目。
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

// 先用 Bundle ID 缩小范围。同一个 App 的不同构建可能共用 Bundle ID，
// 因此每个候选 .app 中的模块还要分别核对 UUID。
async function* appBundles(config, appId) {
  for await (const products of productDirs(config)) {
    for (const app of await children(products)) {
      if (!app.endsWith('.app')) continue;
      const plist = join(app, 'Info.plist');
      const id = await run('plutil', ['-extract', 'CFBundleIdentifier', 'raw', plist]).catch(() => null);
      if (id?.stdout.trim() === appId) yield app;
    }
  }
}

// 批量读取 Mach-O 或 dSYM 的 arm64 UUID，统一成与 SDK 相同的小写无连字符格式。
// 返回 UUID → 本地路径。此处只读标识，后续建立源码索引时才解析调试信息。
async function arm64Images(files) {
  if (!files.length) return new Map();
  const { stdout: ids } = await run('xcrun', ['dwarfdump', '--uuid', ...files]);
  return new Map([...ids.matchAll(/^UUID: ([\dA-F-]+) \(arm64\) (.+)$/gmi)]
    .map(([, uuid, path]) => [uuid.replaceAll('-', '').toLowerCase(), path]));
}

// 为 Frida 枚举出的已加载模块寻找本地编译产物。主程序、Framework 和动态库
// 各自按 UUID 匹配，即使主程序已重新编译，仍可使用版本匹配的 Framework。
//
// 例如，SDK 传入 { path: 'Frameworks/Search.framework/Search', uuid }。
// 匹配后返回 { images, dsyms }，两组条目都是 { uuid, path }，path 为 Mac 本地路径。
//   images 中的 Mach-O 交给 LLDB 读取 Debug Map，定位包含 DWARF 的 .o 文件。
//   dsyms 已包含链接后的 DWARF，后续可直接用 dwarfdump 读取编译单元。
export async function discoverImages(config, appId, modules) {
  // 1. 显式指定 dSYM 时跳过 DerivedData 搜索。若 SDK 未返回模块，
  //    则保留所有指定的 arm64 符号文件，否则只保留已加载模块的 UUID。
  if (config.dsymPaths.length) {
    const symbols = await arm64Images([...new Set(config.dsymPaths)]);
    if (!symbols.size) throw new Error('No arm64 debug symbols in ios.debugger.dsymPaths');
    const loaded = new Set(modules.map(m => m.uuid));
    const dsyms = [];
    for (const [uuid, path] of symbols) {
      if (!loaded.size || loaded.has(uuid)) dsyms.push({ uuid, path });
    }
    return { images: [], dsyms };
  }
  // 2. 自动发现需要把设备传来的路径拼到本地 .app 下，先校验 UUID 和
  //    相对路径，拒绝绝对路径、空路径段以及 . 和 .. 路径段。
  if (!modules.length || modules.some(({ path, uuid }) => !/^[a-f0-9]{32}$/.test(uuid)
      || typeof path !== 'string' || path.split('/').some(part => !part || part === '..' || part === '.'))) {
    throw new Error('Expected loaded iOS images or ios.debugger.dsymPaths');
  }
  // 3. remaining 只记录尚未匹配的 UUID 和包内相对路径。
  //    同一个 App 的多个本地构建可以分别提供不同模块。
  const remaining = new Map(modules.map(m => [m.uuid, m.path]));
  const images = [], dsyms = [];
  for await (const app of appBundles(config, appId)) {
    // 4. 沿用设备上的包内布局，例如 <本地 .app>/Frameworks/Search.framework/Search。
    //    只检查尚未匹配的模块，无需递归扫描整个 .app。
    const files = [];
    for (const path of remaining.values()) {
      const file = join(app, path);
      if (await stat(file).catch(() => null)) files.push(file);
    }
    // 5. 分别读取 .app 内的二进制文件和 .app 同级目录下的 dSYM。
    const binaries = await arm64Images(files);
    const symbols = await arm64Images((await children(dirname(app))).filter(p => p.endsWith('.dSYM')));
    // 6. 在当前候选构建中优先使用 UUID 匹配的 dSYM。否则要求 Mach-O 的
    //    UUID 和包内路径都匹配。首次匹配后移出 remaining，后续构建只补缺。
    for (const [uuid, path] of remaining) {
      if (symbols.has(uuid)) dsyms.push({ uuid, path: symbols.get(uuid) });
      else if (binaries.get(uuid) === join(app, path)) images.push({ uuid, path: binaries.get(uuid) });
      else continue;
      remaining.delete(uuid);
    }
    if (!remaining.size) break;
  }
  // 7. 允许部分匹配，缺少某个模块不影响其他模块建立源码索引。
  //    只有自动搜索完全没有匹配时，才提示用户设置或检查 derivedDataPath。
  if (images.length || dsyms.length) return { images, dsyms };
  const hint = config.derivedDataPath
    ? `Check ios.debugger.derivedDataPath (${config.derivedDataPath})`
    : 'Set ios.debugger.derivedDataPath';
  throw new Error(`No matching Xcode build for ${appId}. ${hint} in .meu/config.json. Use the directory containing Build/Products.`);
}
