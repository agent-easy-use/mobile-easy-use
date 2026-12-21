import { createWriteStream } from 'node:fs';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { openPromise } from 'yauzl';
import { ZipFile } from 'yazl';

// Index metadata only. Keep the input open until all lazy output streams have finished.
export async function withZip(path, action) {
  const zip = await openPromise(path, { autoClose: false, lazyEntries: true, strictFileNames: true });
  try {
    const entries = new Map();
    for await (const entry of zip.eachEntry()) {
      const { fileName, externalFileAttributes } = entry;
      if ((externalFileAttributes >>> 28) === 0xa || entries.has(fileName)) {
        throw new Error(`Symlink or duplicate archive entry: ${fileName}`);
      }
      if (!fileName.endsWith('/')) entries.set(fileName, entry);
    }
    function stream(name) {
      const entry = entries.get(name);
      if (!entry) throw new Error(`Missing archive entry: ${name}`);
      return zip.openReadStreamPromise(entry);
    }
    return await action({ entries, stream, read: async name => buffer(await stream(name)) });
  } finally {
    zip.close();
  }
}

export function copyEntry(output, input, name, target = name, { compress } = {}) {
  const entry = input.entries.get(name);
  // In particular, resources.arsc and uncompressed DEX entries must remain stored.
  const options = { compress: compress ?? (entry.compressionMethod !== 0), size: entry.uncompressedSize };
  output.addReadStreamLazy(target, options, callback => {
    input.stream(name).then(stream => {
      stream.on('error', error => output.emit('error', error));
      callback(null, stream);
    }, callback);
  });
}

export async function writeZip(path, populate) {
  const output = new ZipFile();
  output.on('error', error => output.outputStream.destroy(error));
  const done = pipeline(output.outputStream, createWriteStream(path));
  try {
    populate(output);
    output.end();
  } catch (error) {
    output.outputStream.destroy(error);
  }
  await done;
}
