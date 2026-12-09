import { readFileAction, writeFileAction } from './files.js';
import { annotateScreenshotAction } from './annotate-screenshot.js';
import { compareScreenshotAction } from './compare-screenshot.js';

import { debuggerActions } from '../ios/debugger/index.js';

const actions = new Map([
  ...debuggerActions,
  ['file.read', readFileAction],
  ['file.write', writeFileAction],
  ['screenshot.annotate', annotateScreenshotAction],
  ['screenshot.compare', compareScreenshotAction],
  ['ios.input.perform', ({ command }, _data, session) => {
    if (!session.iosRunner) throw new Error('RUNNER_UNAVAILABLE: iOS Runner is not configured');
    return session.iosRunner.perform(command);
  }],
]);

export function handleControllerRequest(session, request, data) {
  const action = actions.get(request.action);
  if (!action) throw new Error(`Host action is not configured: ${request.action}`);
  return action(request.payload, data, session);
}

