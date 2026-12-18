#!/usr/bin/env node
import { createClient } from '../client/lifecycle.js';
import { runCli } from './run.js';

await runCli(process.argv.slice(2), createClient());
