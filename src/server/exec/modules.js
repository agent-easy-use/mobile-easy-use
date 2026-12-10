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

export async function loadEntryModule(sdk, { filePath, source, cwd }) {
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
  const filename = resolve(cwd ?? process.cwd(), filePath ?? '__meu_inline__.js');
  const name = filename + '?exec=' + ++nextModuleId;
  const path = filePath === undefined ? name : filename;
  const code = filePath === undefined ? source : await readFile(filename, 'utf8');
  await visit(path, code, [path], name);
  return name;
}
