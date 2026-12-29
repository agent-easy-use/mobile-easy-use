import { readFile, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, normalize, resolve, sep } from 'node:path';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validPath = value => typeof value === 'string' && value.trim().length > 0;

// Settings are interpolated into LLDB commands. Accept one literal token
// per setting so config values cannot introduce another command.
function validLldb(lldb) {
  if (!object(lldb)) return false;
  const { frameworkPath, settings = {} } = lldb;
  if (frameworkPath !== undefined && !validPath(frameworkPath)) return false;
  if (!object(settings)) return false;
  return Object.entries(settings).every(([key, value]) =>
    /^[\w.-]+$/.test(key) && ['string', 'boolean', 'number'].includes(typeof value)
    && /^[\w./+-]+$/.test(String(value)));
}

export async function readDebuggerConfig(cwd) {
  const configPath = resolve(cwd, '.meu/config.json');
  let config = {};
  try {
    config = JSON.parse(await readFile(configPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Invalid config ${configPath}: ${error.message}`, { cause: error });
  }
  if (!object(config)
      || (config.ios !== undefined && !object(config.ios))
      || (config.ios?.debugger !== undefined && !object(config.ios.debugger))) {
    throw new Error(`Invalid ios.debugger configuration in ${configPath}`);
  }
  const { dsymPaths = [], projectRootPath = cwd, derivedDataPath, sourceMap = {}, lldb = {} } = config.ios?.debugger ?? {};
  if (!Array.isArray(dsymPaths) || !dsymPaths.every(validPath)) {
    throw new Error(`ios.debugger.dsymPaths must be an array of non-empty paths in ${configPath}`);
  }
  if (!validPath(projectRootPath)) throw new Error(`Invalid ios.debugger.projectRootPath in ${configPath}`);
  if (derivedDataPath !== undefined && !validPath(derivedDataPath)) {
    throw new Error(`Invalid ios.debugger.derivedDataPath in ${configPath}`);
  }
  if (!object(sourceMap) || !Object.entries(sourceMap).every(([from, to]) => validPath(from) && validPath(to))) {
    throw new Error(`Invalid ios.debugger.sourceMap in ${configPath}`);
  }
  if (!validLldb(lldb)) throw new Error('Invalid ios.debugger.lldb in ' + configPath);
  return {
    lldb: {
      frameworkPath: lldb.frameworkPath && resolve(cwd, lldb.frameworkPath),
      settings: lldb.settings ?? {},
    },
    dsymPaths: dsymPaths.map(path => resolve(dirname(configPath), path)),
    projectRootPath: resolve(cwd, projectRootPath),
    derivedDataPath: derivedDataPath && resolve(cwd, projectRootPath, derivedDataPath),
    sourceMap,
  };
}

// Only debug paths are remapped. The user's file stays relative to the command's cwd.
export async function localSourcePath(file, { projectRootPath, sourceMap }) {
  let path = normalize(file);
  for (const [from, to] of Object.entries(sourceMap)) {
    const prefix = normalize(from);
    const dir = prefix.endsWith(sep) ? prefix : prefix + sep;
    if (prefix === '.' && !isAbsolute(path)) path = resolve(projectRootPath, to, path);
    else if (path === prefix) path = resolve(projectRootPath, to);
    else if (path.startsWith(dir)) path = resolve(projectRootPath, to, path.slice(dir.length));
    else continue;
    break;
  }
  try {
    return await realpath(resolve(projectRootPath, path));
  } catch (error) {
    // An unrelated unit may refer to generated sources absent on this Mac.
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  }
}
