import { resolve } from 'node:path';
import { argumentTypes } from './method-definition.js';

export function codeLocation(values) {
  const line = Number(values.line);
  if (!/^\d+$/.test(values.line) || !Number.isSafeInteger(line) || line < 1) throw new Error('--line requires a positive integer');
  let definition;
  if (values.file !== undefined) {
    if (!values.file.trim() || ['class', 'method', 'argument-types'].some(k => values[k] !== undefined)) throw new Error('Use --file alone with --line for an iOS location');
    definition = { kind: 'source', file: resolve(values.file), line };
  } else {
    if (!values.class?.trim() || !values.method?.trim()) throw new Error('Provide --class and --method for an Android location');
    definition = { className: values.class, method: values.method, fileLine: line };
    if (values['argument-types'] !== undefined) definition.argumentTypes = argumentTypes(values['argument-types']);
  }
  return definition;
}
