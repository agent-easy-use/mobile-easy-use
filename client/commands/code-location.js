import { resolve } from 'node:path';

export function sourceLocation(values) {
  if (!values.file?.trim()) throw new Error('--file is required for a source location');
  const line = Number(values.line);
  if (!/^\d+$/.test(values.line) || !Number.isSafeInteger(line) || line < 1)
    throw new Error('--line requires a positive integer');
  return { file: resolve(values.file), line };
}
