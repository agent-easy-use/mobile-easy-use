import { requestController } from '../../../common/controller.js';

async function readFile(filePath) {
  const { ok, responsePayload } = await requestController('file.read', { filePath });
  if (!ok) throw new Error(responsePayload.error.message);
  return responsePayload;
}

/**
 * 从源码的 package 声明提取包名，供文件断点与运行时类的包名匹配。
 * next() 从头逐词扫描，跳过注释，把字符串和字符字面量作为一个词，直到找到独立的 package 关键字。
 * 例如遇到 Kotlin 声明 package com.demo.`when`，先收集 com，每遇到一个点就读取下一段，
 * 去掉标识符两侧的反引号，最后将 ["com", "demo", "when"] 用点拼成 "com.demo.when"。
 * @param {string} source 从 host 文件读取的 Java 或 Kotlin 源码全文。
 * @param {boolean} kotlin 是否按 Kotlin 规则处理可嵌套的块注释。
 * @returns {string} 点分包名，如 `com.demo.search`。在 package 之前遇到 import
 *   或扫描到文件末尾仍未找到声明时，返回空字符串，表示默认包。
 * @throws {Error} 扫描到未闭合的块注释，或在 package 或点号后缺少包名标识符。
 */
export function sourcePackage(source, kotlin) {
  const tokens = /\/\*|\/\/[^\r\n]*|"""[\s\S]*?"""|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`\r\n]+`|[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*|[^\s]/gu;
  function next() {
    let match;
    while ((match = tokens.exec(source))) {
      if (match[0].startsWith('//')) continue;
      if (match[0] !== '/*') return match[0];
      const delimiters = kotlin ? /\/\*|\*\//g : /\*\//g;
      delimiters.lastIndex = tokens.lastIndex;
      let depth = 1;
      while (depth) {
        const delimiter = delimiters.exec(source);
        if (!delimiter) throw new Error('Unterminated source comment');
        depth += delimiter[0] === '/*' ? 1 : -1;
      }
      tokens.lastIndex = delimiters.lastIndex;
    }
    return null;
  }

  let token;
  while ((token = next()) !== null && token !== 'package') {
    if (token === 'import') return '';
  }
  if (!token) return '';
  const parts = [];
  do {
    token = next();
    if (!token || !/^[$_`\p{ID_Start}]/u.test(token)) throw new Error('Invalid source package declaration');
    parts.push(token.replace(/^`|`$/g, ''));
  } while (next() === '.');
  return parts.join('.');
}

export async function resolveSource(definition) {
  const { file, line } = definition;
  if (typeof file !== 'string' || !file.split('/').pop() || file.includes('\0')) throw new TypeError('Expected a source file');
  if (!Number.isSafeInteger(line) || line < 1 || line > 0x7fffffff) throw new TypeError('line must be a positive integer');
  if (Object.keys(definition).some(key => !['file', 'line', 'condition'].includes(key))) throw new TypeError('Unexpected source location option');
  return { file: file.split('/').pop(), packageName: sourcePackage(await readFile(file), file.endsWith('.kt')) };
}
