import { runCli } from '../../../src/cli/run.js';
import { testClient } from './client.js';

await runCli(process.argv.slice(3), testClient(Number(process.argv[2])));
