import { runMcp } from '../../../src/mcp/stdio.js';
import { testClient } from './client.js';

runMcp(testClient(Number(process.argv[2])));
