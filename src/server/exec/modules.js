import { readFile } from 'node:fs/promises';
import { isBuiltin } from 'node:module';
import { dirname, resolve } from 'node:path';
import { ImportType, init, parse } from 'es-module-lexer';

let nextModuleId = 0;

function parseModule(filename, source) {
  const [imports] = parse(source, filename);
  const dependencies = new Set();
  const chunks = [];
  let offset = 0;
  for (const item of imports) {
    if (item.t === ImportType.ImportMeta) continue;
    if (item.t !== ImportType.Static) {
      const kind = item.d >= 0 ? 'Dynamic import' : 'Import syntax';
      throw new Error(`${kind} is unsupported in ${filename}: ${source.slice(item.ss, item.se)}`);
    }
    const specifier = item.n;
    if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
      const kind = isBuiltin(specifier) ? 'Node builtin' : 'Non-relative import';
      throw new Error(`${kind} "${specifier}" is unsupported in ${filename}`);
    }
    if (!/\.m?js$/.test(specifier)) throw new Error(`Expected .js or .mjs in ${filename}: ${specifier}`);
    const path = resolve(dirname(filename), specifier);
    dependencies.add(path);
    // GumJS does not collapse interior ".." segments. Link to the exact registered name.
    chunks.push(source.slice(offset, item.s - 1), JSON.stringify(path));
    offset = item.e + 1;
  }
  return { source: chunks.join('') + source.slice(offset), dependencies: [...dependencies] };
}

// File references start with an explicit directory. Comments at the start of inline ESM are ordinary source.
function moduleInput(script, cwd) {
  if (typeof script !== 'string' || !script.trim()) throw new Error('Expected a module source or file reference');
  const text = script.trim();
  if (/^(?:\.{1,2}[/\\]|\/(?![/*])|[A-Za-z]:[/\\])/.test(text) && !/[\r\n]/.test(text)) {
    const match = /^(.+\.m?js)(?:#([^#\s]+))?$/.exec(text);
    if (match) return { filePath: resolve(cwd, match[1]), method: match[2] ?? 'default' };
  }
  return { source: script, method: 'default' };
}

export async function loadEntryModule(sdk, script, cwd = process.cwd()) {
  const { filePath, method, source } = moduleInput(script, cwd);
  await init;
  const loaded = new Set();
  async function visit(path, code, ancestors, moduleName = path) {
    const module = parseModule(path, code);
    const missing = module.dependencies.length ? await sdk.filterUnloadedModules(module.dependencies) : [];
    for (const dependency of missing) {
      if (loaded.has(dependency)) continue;
      if (ancestors.includes(dependency)) {
        throw new Error(`Circular import: ${[...ancestors, dependency].join(' -> ')}`);
      }
      let dependencySource;
      try {
        dependencySource = await readFile(dependency, 'utf8');
      } catch (error) {
        throw new Error(`Cannot read ${dependency} imported by ${path}: ${error.message}`, { cause: error });
      }
      await visit(dependency, dependencySource, [...ancestors, dependency]);
    }
    await sdk.loadModule({ path: moduleName, source: module.source });
    loaded.add(moduleName);
  }
  const filename = filePath ?? resolve(cwd, '__meu_inline__.js');
  const name = filename + '?exec=' + ++nextModuleId;
  const code = source ?? await readFile(filename, 'utf8');
  const importer = filePath ?? name;
  await visit(importer, code, [importer], name);
  return { path: name, method };
}
