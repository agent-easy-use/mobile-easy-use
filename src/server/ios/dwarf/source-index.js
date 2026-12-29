import { localSourcePath, readDebuggerConfig } from './config.js';
import { compileUnits, discoverImages } from './artifacts.js';
import { querySymbols } from './lldb.js';

/**
 * @typedef {{ uuid: string, path: string }} Image
 * @typedef {{ file: string, image: Image, object: string, index: number }} ObjectSource
 * @typedef {{ file: string, image: Image, unit: object }} DsymSource
 */

// Stage 1: turn the app's loaded images into a lookup by canonical source
// path. For example, /project/Search.m maps to its framework, Search.o and
// compile unit index. A dSYM supplies the compile unit directly.
async function buildSourceIndex(session) {
  const config = await readDebuggerConfig(session.activeCwd ?? process.cwd());
  const modules = await session.sdkScript.exports.loadedImages();
  /** @type {Map<string, ObjectSource | DsymSource | null>} */
  const sources = new Map();
  async function add(entry) {
    const path = await localSourcePath(entry.file, config);
    if (!path) return;
    // Once ambiguous, a path stays ambiguous even if a third match appears.
    sources.set(path, sources.has(path) ? null : entry);
  }

  const { images, dsyms } = await discoverImages(config, session.target.appId, modules);
  if (images.length) {
    const maps = await querySymbols(config, 'objectFiles', { images });
    for (const [i, rows] of maps.entries()) {
      for (const [index, [file, object]] of rows.entries()) {
        await add({ file, object, index, image: images[i] });
      }
    }
  }
  for (const image of dsyms) {
    for (const unit of await compileUnits(image.path)) await add({ file: unit.file, image, unit });
  }
  return { config, sources };
}

// Freeze the debugger configuration on first use and share the in-flight
// build. A failed build leaves the session free to retry on the next request.
export function getSourceIndex(session) {
  return session.iosSourceIndex ??= buildSourceIndex(session).catch(error => {
    delete session.iosSourceIndex;
    throw error;
  });
}
