import { getCallback } from './callback.js';

/**
 * @param {object} command
 * @param {'method'|'field'|'source'|'list'|'remove'} command.action
 * @param {object} [command.definition] 方法、字段或源码位置。
 * @param {object} [command.values] 源码行命中时写入的局部变量常量映射。
 * @param {*} [command.value] 字段的固定值，与 valueJs 二选一。
 * @param {{path: string, method: string}} [command.valueJs] 安装时调用一次，产生字段值或 source 变量映射的同步无参函数。
 * @param {{path: string, method: string}} [command.conditionJs] 同步谓词模块引用。
 * @param {string} [command.earlyReturn] Android JSON 返回值。
 * @param {{path: string, method: string}} [command.earlyReturnJs] Android 写入变量后计算提前返回值的同步函数。
 * @param {*} [command.returnValue] 固定返回值，与 returnJs 二选一。
 * @param {{path: string, method: string}} [command.returnJs] 根据原方法实参计算返回值的同步函数。
 * @param {{path: string, method: string}} [command.filterJs] 仅在同步函数返回 true 时替换。
 * @param {string} [command.overrideId] override remove 的资源 ID。
 * @returns {Promise<object|Array>} 安装或移除返回 ID，list 返回记录数组。
 */
export async function execOverride(command) {
  switch (command.action) {
    case 'list':
      return globalThis.override.list();
    case 'remove':
      await globalThis.override.remove(command.overrideId);
      return { overrideId: command.overrideId };
    case 'source': {
      const { definition, valueJs, earlyReturnJs } = command;
      let values = command.values;
      const android = !!globalThis.Java;
      if (!android && (command.earlyReturn !== undefined || earlyReturnJs !== undefined)) throw new Error('Source early return requires Android');
      if (values !== undefined && valueJs !== undefined) throw new Error('Choose --values or --value-js');
      if (command.earlyReturn !== undefined && earlyReturnJs !== undefined) throw new Error('Choose --early-return or --early-return-js');
      const condition = command.conditionJs !== undefined
        ? getCallback(command.conditionJs, 'condition-js')
        : undefined;
      let earlyReturn = command.earlyReturn;
      if (earlyReturnJs !== undefined) earlyReturn = getCallback(earlyReturnJs, 'early-return-js');
      else if (android && earlyReturn !== undefined) earlyReturn = JSON.parse(earlyReturn);
      if (valueJs !== undefined) {
        const factory = getCallback(valueJs, 'value-js');
        if (android) Java.performNow(() => { values = factory(); });
        else values = factory();
        if (Object.prototype.toString.call(values) !== '[object Object]' || typeof values.then === 'function') {
          throw new Error('--value-js must synchronously return a variable mapping');
        }
      }
      if (values !== undefined && (!values || typeof values !== 'object' || Array.isArray(values))) {
        throw new Error('Expected a variable mapping');
      }
      const overrideId = await globalThis.override.source({ ...definition, condition }, values, earlyReturn);
      return { overrideId };
    }
    case 'field': {
      if (!globalThis.Java) throw new Error('override field requires an Android static field');
      const { definition, valueJs } = command;
      let value = command.value;
      if (valueJs !== undefined) {
        const factory = getCallback(valueJs, 'value-js');
        Java.performNow(() => { value = factory(); });
        if (value === undefined || typeof value?.then === 'function') {
          throw new Error('--value-js must return a field value synchronously');
        }
      }
      const overrideId = await globalThis.override.field(definition, value);
      return { overrideId };
    }
    case 'method': {
      const { definition } = command;
      if (definition.selector && globalThis.override.list().some(e =>
        e.definition.className === definition.className && e.definition.selector === definition.selector)) {
        throw new Error('Selector already overridden in this session');
      }
      const filter = command.filterJs === undefined ? undefined : getCallback(command.filterJs, 'filter-js');
      const replacement = command.returnJs === undefined ? command.returnValue : getCallback(command.returnJs, 'return-js');
      const overrideId = await globalThis.override.method({ ...definition, filter }, replacement);
      return { overrideId };
    }
    default: throw new Error('Unknown override action: ' + command.action);
  }
}
