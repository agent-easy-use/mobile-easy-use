/**
 * 在当前 App 会话内执行一条结构化命令。
 * @param {object} command 已由 CLI 解析并经 server 转发的命令对象。
 * @param {'drive'} command.name 命令组。
 * @param {'click'|'long-press'|'input'|'scroll'|'wait'} command.action 要执行的动作。
 * @param {string|string[]|{x: number, y: number}} command.target 平台元素标识、路径或坐标；wait 只接受标识或路径。
 * @param {string} [command.text] input 必填，要输入的文本。
 * @param {'up'|'down'|'left'|'right'} [command.direction] scroll 必填，手指滑动方向。
 * @param {'exists'|'visible'|'hidden'|'focused'|'enabled'} [command.state] wait 必填，等待的元素状态。
 * @param {number} [command.timeoutMs] wait 的超时时间，单位为毫秒。
 * @param {number} [command.intervalMs] wait 的轮询间隔，单位为毫秒。
 * @returns {Promise<object>} 原样返回 SDK 动作结果。成功时 ok 为 true；
 *   动作失败或等待超时时 ok 为 false，error 含 code 和 message。结果保留平台诊断字段。
 * @throws {Error} 命令组或动作未知时同步抛出。
 */
export function execCommand(command) {
  if (command?.name !== 'drive') throw new Error('Unknown CLI command: ' + command?.name);
  const { drive } = globalThis;
  const { target } = command;
  switch (command.action) {
    case 'click': return drive.click(target);
    case 'long-press': return drive.longPress(target);
    case 'input': return drive.input(target, command.text);
    case 'scroll': return drive.scroll(target, command.direction);
    case 'wait': return drive.wait(target, command.state, {
      timeoutMs: command.timeoutMs, intervalMs: command.intervalMs,
    });
    default: throw new Error('Unknown drive action: ' + command.action);
  }
}
