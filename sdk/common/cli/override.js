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
 * @param {'method'|'field'|'code'|'list'|'remove'} command.action
 * @param {object} [command.definition] 方法、字段或源码位置。
 * @param {object} [command.values] 源码行命中时写入的局部变量常量映射。
 * @param {*} [command.value] 字段的固定值，与 valueJs 二选一。
 * @param {string} [command.valueJs] 安装时调用一次，产生字段值或 Android code 变量映射的同步无参函数。
 * @param {string} [command.condition] Android 传接收 { get } 的同步 JS 谓词源码，iOS 传 LLDB 条件表达式。
 * @param {*} [command.earlyReturn] Android 固定返回值或 iOS 原生返回表达式。
 * @param {string} [command.earlyReturnJs] Android 写入变量后计算提前返回值的同步函数。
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
    case 'code': {
      const { definition, valueJs, earlyReturnJs } = command;
      let values = command.values;
      const android = !!globalThis.Java;
      if (android ? !definition?.className : definition?.kind !== 'source') {
        throw new Error('Code location does not match the session platform');
      }
      if (!android && (valueJs !== undefined || earlyReturnJs !== undefined)) throw new Error('JavaScript code callbacks require Android');
      if (values !== undefined && valueJs !== undefined) throw new Error('Choose --values or --value-js');
      if (command.earlyReturn !== undefined && earlyReturnJs !== undefined) throw new Error('Choose --early-return or --early-return-js');
      const id = prefix + '-' + ++sequence;
      const condition = android && command.condition !== undefined
        ? await loadCallback(command.condition, id, 'condition')
        : command.condition;
      const earlyReturn = earlyReturnJs === undefined ? command.earlyReturn : await loadCallback(earlyReturnJs, id, 'early-return-js');
      if (valueJs !== undefined) {
        const factory = await loadCallback(valueJs, id, 'value-js');
        Java.performNow(() => { values = factory(); });
        if (Object.prototype.toString.call(values) !== '[object Object]' || typeof values.then === 'function') {
          throw new Error('--value-js must synchronously return a variable mapping');
        }
      }
      if (values !== undefined && (!values || typeof values !== 'object' || Array.isArray(values))) {
        throw new Error('Expected a variable mapping');
      }
      if (!android && values !== undefined) {
        values = Object.fromEntries(Object.entries(values).map(([name, value]) => [
          name, typeof value === 'number' || typeof value === 'boolean' ? String(value) : value,
        ]));
      }
      const remove = await globalThis.override.code({ ...definition, condition }, values, earlyReturn);
      entries.set(id, { overrideId: id, definition, remove });
      return { overrideId: id };
    }
    case 'field': {
      if (!globalThis.Java) throw new Error('override field requires an Android static field');
      const { definition, valueJs } = command;
      const id = prefix + '-' + ++sequence;
      let value = command.value;
      if (valueJs !== undefined) {
        const factory = await loadCallback(valueJs, id, 'value-js');
        Java.performNow(() => { value = factory(); });
        if (value === undefined || typeof value?.then === 'function') {
          throw new Error('--value-js must return a field value synchronously');
        }
      }
      const remove = await globalThis.override.field(definition, value);
      entries.set(id, { overrideId: id, definition, remove });
      return { overrideId: id };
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
