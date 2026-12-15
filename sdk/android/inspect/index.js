import { createInspect } from '../../common/inspect.js';
import { ui } from './ui/index.js';
import { log } from './log.js';
import { method } from './method.js';
import { source } from './source.js';

export const inspect = createInspect({ log, method, source, ui });
