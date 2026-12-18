import { runServer } from '../../../src/server/main.js';

await runServer({ port: Number(process.argv[2]) });
