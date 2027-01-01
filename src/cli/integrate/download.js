import { createHash } from 'node:crypto';
import { createWriteStream, statSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createOutput } from '../output.js';
import { run } from './tools.js';

const releases = 'https://github.com/agent-easy-use/mobile-easy-use/releases/download';
const mb = bytes => (bytes / 1e6).toFixed(1) + ' MB';

async function download({ kind, version, githubTag, sha256 }, file) {
  const url = `${releases}/${githubTag}/mobile-easy-use-${kind}-${version}.tar.gz`;
  const output = createOutput(process.stderr);
  const label = `Downloading ${kind} ${version}`;
  output.line(label);
  const response = await fetch(url, { signal: AbortSignal.timeout(600_000) });
  if (!response.ok || !response.body) throw new Error(`Download failed (${response.status}): ${url}`);
  const total = Number(response.headers.get('content-length'));
  let received = 0, nextUpdate = 0;
  const hash = createHash('sha256');
  // Hash on the way to disk. Only interactive terminals get interim byte counts.
  async function* track(chunks) {
    for await (const chunk of chunks) {
      hash.update(chunk);
      received += chunk.length;
      if (process.stderr.isTTY && process.env.TERM !== 'dumb' && Date.now() >= nextUpdate) {
        const progress = total ? `${mb(received)} / ${mb(total)} (${Math.floor(received * 100 / total)}%)` : mb(received);
        output.status(`${label}  ${progress}`);
        nextUpdate = Date.now() + 200;
      }
      yield chunk;
    }
  }
  try {
    await pipeline(response.body, track, createWriteStream(file));
  } finally {
    output.clear();
  }
  if (hash.digest('hex') !== sha256) throw new Error(`Checksum mismatch for ${kind} ${version}`);
  output.line(`Verified ${kind} (${mb(received)}). Extracting...`);
}

export async function installArtifact(asset, destination, required, subtree = '') {
  const complete = dir => required.every(name => {
    const file = statSync(join(dir, name), { throwIfNoEntry: false });
    return file?.isFile() && file.size > 0;
  });
  if (complete(destination)) return;

  // Stage beside the destination. Only publish the selected Maven version or
  // iOS bundle after the archive and its extracted layout have both passed.
  const parent = dirname(destination);
  await mkdir(parent, { recursive: true });
  const work = await mkdtemp(join(parent, '.meu-'));
  try {
    const file = join(work, 'artifact.tar.gz');
    const unpacked = join(work, 'unpacked');
    await download(asset, file);
    await mkdir(unpacked);
    run('tar', ['-xzf', file, '-C', unpacked]);
    const source = join(unpacked, subtree);
    if (!complete(source)) throw new Error(`Incomplete archive for ${asset.kind} ${asset.version}`);
    if (complete(destination)) return;
    // Preserve unrelated files in an existing, partially populated directory.
    if (statSync(destination, { throwIfNoEntry: false })) await cp(source, destination, { recursive: true });
    else await rename(source, destination);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
