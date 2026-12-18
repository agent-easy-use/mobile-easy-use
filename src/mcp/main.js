#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { createClient } from '../client/lifecycle.js';
import { runMcp } from './stdio.js';

parseArgs({ options: {} });
runMcp(createClient());
