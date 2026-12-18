import { execDrive } from './drive.js';
import { execInspect } from './inspect.js';
import { execOverride } from './override.js';

/**
 * @param {{name: 'drive'|'inspect'|'override', action: string}} command 当前 App 会话的结构化命令。
 * @returns {Promise<void|boolean|object|Array>} 对应命令处理函数的执行结果。
 */
export function execCommand(command) {
  switch (command?.name) {
    case 'drive': return execDrive(command);
    case 'inspect': return execInspect(command);
    case 'override': return execOverride(command);
    default: throw new Error('Unknown CLI command: ' + command?.name);
  }
}
