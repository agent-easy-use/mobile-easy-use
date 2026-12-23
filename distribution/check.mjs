import { resolveRelease } from '../src/cli/integrate/artifacts.js';

const { releaseVersion } = resolveRelease();
console.log(`MEU release ${releaseVersion}`);
