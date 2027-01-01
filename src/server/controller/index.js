import { resolveSource } from '../ios/dwarf/index.js';
import { readFileAction, writeFileAction } from './files.js';
import { annotateScreenshotAction } from './annotate-screenshot.js';
import { compareScreenshotAction } from './compare-screenshot.js';

const actions = new Map([
  ['ios.source.resolve', resolveSource],
  ['file.read', readFileAction],
  ['file.write', writeFileAction],
  ['screenshot.annotate', annotateScreenshotAction],
  ['screenshot.compare', compareScreenshotAction],
]);

export function handleControllerRequest(session, request, data) {
  const action = actions.get(request.action);
  if (!action) throw new Error(`Host action is not configured: ${request.action}`);
  return action(request.payload, data, session);
}
