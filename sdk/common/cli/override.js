// One registry per loaded SDK. The closure and callback stay in the target App.
const entries = new Map();
const prefix = 'ov-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
let sequence = 0;

async function loadCallback(source, id, flag) {
  if (typeof source !== 'string' || !source.trim()) throw new Error('--' + flag + ' requires a function expression');
  const module = await Script.load('/meu/' + id + '-' + flag + '.js', 'export default (\n' + source + '\n);');
  if (Object.prototype.toString.call(module.default) !== '[object Function]' || typeof module.default !== 'function') {
    throw new Error('--' + flag + ' must be a synchronous function');
  }
  return module.default;
}

async function removeEntry(entry) {
  if (entry.error) throw new Error(entry.error);
  try {
    await entry.remove();
  } catch (error) {
    entry.error = String(error);
    throw error;
  }
  entries.delete(entry.overrideId);
}

/**
 * @param {object} command
 * @param {'method'|'list'|'remove'} command.action
 * @param {object} [command.definition] override method 的平台方法定义。
 * @param {*} [command.returnValue] 固定返回值，与 returnJs 二选一。
 * @param {string} [command.returnJs] 根据原方法实参计算返回值的同步函数源码。
 * @param {string} [command.filterJs] 仅在同步函数返回 true 时替换。
 * @param {string} [command.overrideId] override remove 的资源 ID。
 * @returns {Promise<object|Array>} 安装或移除返回 ID，list 返回记录数组。
 */
export async function execOverride(command) {
  switch (command.action) {
    case 'list':
      return [...entries.values()].map(({ overrideId, definition, error }) => ({
        overrideId, definition, ...(error ? { error } : {}),
      }));
    case 'remove': {
      const entry = entries.get(command.overrideId);
      if (!entry) throw new Error('Unknown override ID: ' + command.overrideId);
      await removeEntry(entry);
      return { overrideId: entry.overrideId };
    }
    case 'method': {
      const { definition } = command;
      if (definition.selector && [...entries.values()].some(e =>
        e.definition.className === definition.className && e.definition.selector === definition.selector)) {
        throw new Error('Selector already overridden in this session');
      }
      const id = prefix + '-' + ++sequence;
      const filter = command.filterJs === undefined ? undefined : await loadCallback(command.filterJs, id, 'filter-js');
      const replacement = command.returnJs === undefined ? command.returnValue : await loadCallback(command.returnJs, id, 'return-js');
      const remove = await globalThis.override.method({ ...definition, filter }, replacement);
      entries.set(id, { overrideId: id, definition, remove });
      return { overrideId: id };
    }
    default: throw new Error('Unknown override action: ' + command.action);
  }
}
