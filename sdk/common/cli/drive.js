/**
 * @param {object} command
 * @param {'click'|'long-press'|'input'|'scroll'|'wait'} command.action
 * @param {string|string[]|{x: number, y: number}} [command.target] drive 目标；wait 只接受标识或路径。
 * @param {string} [command.text] input 的文本。
 * @param {string} [command.direction] scroll 的手指滑动方向。
 * @param {string} [command.state] wait 等待的元素状态。
 * @param {number} [command.timeoutMs] wait 的超时时间（毫秒）。
 * @param {number} [command.intervalMs] wait 的轮询间隔（毫秒）。
 * @returns {Promise<object>} 对应 SDK 动作的执行结果。
 */
export function execDrive(command) {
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
