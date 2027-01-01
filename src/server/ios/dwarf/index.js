import { realpath } from 'node:fs/promises';
import { resolveHostFile } from '../../controller/files.js';
import { localSourcePath, readDebuggerConfig } from './config.js';
import { dump, resolveDsym } from './dsym.js';
import { parseFunction, methodInfo, optionalType } from './parser.js';
import { resolveBreakpoint } from './lldb.js';

/**
 * 将源码位置转换为 Frida 需要的链接地址和局部变量位置。
 * dSYM 已经完成链接地址修正，LLDB 和 dwarfdump 共用同一个地址。
 *
 * 例如在 ApiDemo 的 debuggerTouch(&price) 调用前注册 Hook：
 * 输入 { file: 'APIDebuggerFixture.m', line: 27 }，相对路径从 session.activeCwd 解析。
 * 输出示例（只展示 price）：
 * {
 *   module: 'ApiDemo.debug.dylib', uuid: 'f411eb1cf15038958dd0cd9eac9eeae0',
 *   address: '0x1427c', method: '-[APIDebuggerFixture calculate:]',
 *   language: 'objc', optimized: false,
 *   variables: {
 *     price: { type: 'ObjectiveC::NSObjCRuntime::NSInteger',
 *              register: 29, offsets: [-32] }
 *   }
 * }
 * 命中时 SDK 才能取得本次调用的 FP，price 的存储地址为 FP - 32。
 */
export async function resolveSource({ file, line }, _data, session) {
  if (session.target.platform !== 'ios' || session.state !== 'ready') throw new Error('Expected a ready iOS session');
  if (!Number.isSafeInteger(line) || line < 1) throw new Error('Expected a positive source line');
  const cwd = session.activeCwd ?? process.cwd();
  const path = await realpath(resolveHostFile(file, cwd));
  const config = await readDebuggerConfig(cwd);
  const modules = await session.sdkScript.exports.loadedImages();
  const image = await resolveDsym(config, modules, path);

  // LLDB 可能把相对路径补全成编译时的绝对路径，必须确认仍然是同一份源码。
  const { address, file: resolved } = await resolveBreakpoint(image, line);
  if (resolved !== image.source && await localSourcePath(resolved, config) !== path) {
    throw new Error('Breakpoint resolved to a different source file: ' + resolved);
  }
  const locals = await resolveVariables(image.dsymPath, address, line);
  return { module: image.module, uuid: image.uuid, address, ...locals };
}

async function resolveVariables(path, address, line) {
  // --lookup 只返回地址所在的作用域。再按函数 DIE 偏移读取参数和局部变量。
  const lookup = await dump(path, '--lookup=' + address);
  const pc = Number(address);
  const { id, language, optimized } = parseFunction(lookup, pc);
  const readDie = offset => dump(path, '--debug-info=' + offset, '--show-children');
  const info = methodInfo(await readDie(id), pc, line);

  // 同一个函数内相同的 Swift Optional 类型只需展开一次。
  const types = new Map();
  for (const variable of Object.values(info.variables)) {
    const { typeId } = variable;
    if (!typeId) continue;
    if (!types.has(typeId)) types.set(typeId, await optionalType(typeId, readDie));
    variable.type = types.get(typeId) ?? variable.type;
    delete variable.typeId;
  }
  return { language, optimized, ...info };
}
