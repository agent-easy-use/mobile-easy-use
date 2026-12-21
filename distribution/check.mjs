import { resolveRelease } from '../src/cli/integrate/artifacts.js';

const { releaseVersion, runner } = resolveRelease();
console.log(`MEU release ${releaseVersion}, iOS Runner ${runner.version}`);
