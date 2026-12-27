import { requestController } from '../../../common/controller.js';

async function readFile(filePath) {
  const { ok, responsePayload } = await requestController('file.read', { filePath });
  if (!ok) throw new Error(responsePayload.error.message);
  return responsePayload;
}

const quoted = /"""[\s\S]*?"""|'(?:\\.|[^'\\])*'|`[^`\r\n]+`/;
const literal = quoted.source + '|' + /"(?:\\.|[^"\\])*"/.source;

// Mask comments without moving source lines or columns. Kotlin permits nested block comments.
export function stripComments(source, kotlin) {
  const strings = kotlin ? quoted.source + '|["{}]' : literal;
  const tokens = new RegExp(strings + '|' + /\/\/[^\r\n]*|\/\*/.source, 'g');
  const stringPart = /(?:\\.|[^"\\$]|\$(?!\{))*(?:"|\$\{)/y;
  const braces = [];
  const chunks = [];
  let start = 0, match;
  while ((match = tokens.exec(source))) {
    // Only the closing brace of a template expression resumes the enclosing string.
    const token = match[0];
    if (token === '{' && braces.length) braces.push('block');
    if (token === '"' || (token === '}' && braces.pop() === 'template')) {
      stringPart.lastIndex = tokens.lastIndex;
      const part = stringPart.exec(source);
      if (part) {
        if (part[0].endsWith('${')) braces.push('template');
        tokens.lastIndex = stringPart.lastIndex;
      }
      continue;
    }
    if (!token.startsWith('/')) continue;
    if (token === '/*') {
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
    const comment = source.slice(match.index, tokens.lastIndex);
    chunks.push(source.slice(start, match.index), comment.replace(/[^\r\n]+/g, text => ' '.repeat(text.length)));
    start = tokens.lastIndex;
  }
  chunks.push(source.slice(start));
  return chunks.join('');
}

// Parse the package from comment-free source, including Kotlin backtick identifiers.
function sourcePackage(source) {
  const tokens = new RegExp(literal + '|' + /[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*|[^\s]/u.source, 'gu');
  const next = () => tokens.exec(source)?.[0] ?? null;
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
  const source = stripComments(await readFile(file), file.endsWith('.kt'));
  const newline = /\r(?!\n)/.test(source) ? /\r\n?|\n/ : '\n';
  const content = source.split(newline, line)[line - 1];
  if (content === undefined) throw new Error(`${file}:${line} is outside the source file`);
  if (!content.trim()) throw new Error(`${file}:${line} is blank or contains only comments`);
  return { file: file.split('/').pop(), packageName: sourcePackage(source) };
}
