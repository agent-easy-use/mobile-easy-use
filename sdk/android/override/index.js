import { createOverride } from '../../common/override.js';
import { method } from './method.js';
import { field } from './field.js';
import { source } from './source.js';

export const override = createOverride({ method, field, source });
