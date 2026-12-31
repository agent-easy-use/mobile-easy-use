import { buildCommand } from '../../client/commands/inspect.js';
import * as info from '../../help/inspect.js';
import { callbackSyntax } from '../../help/javascript.js';
import { callbackModule, condition, jsHelp, locator, sessionArguments } from '../schema.js';

const identifier = { type: 'string', pattern: '\\S' };
const stack = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER, description: 'Stack depth (default 0).' };
const tag = { type: 'string', minLength: 1, pattern: '^[^\\u0000]*$' };
const watch = 'Save structuredContent.watchId, then trigger the app behavior. Optionally read records with inspect.current. Call inspect.stop in the same session as soon as observation ends, even if the app action fails. An active watch collects later events and can affect app timing.';
const snapshot = 'Check isError. On success, read structuredContent.data. If collection failed, the snapshot contains structuredContent.error and may include partial records in structuredContent.data. Other errors may have no data.';
const watchId = { ...identifier, description: 'ID returned when the watch started in this session.' };

function tool(action, description, inputSchema, operation) {
  const name = operation ? 'inspect.ui.' + operation : 'inspect.' + action;
  return {
    name, description, inputSchema,
    async run(client, { state, ...options }) {
      const input = { ...options, action };
      if (action === 'ui') input.operation = state ?? operation;
      if (action === 'log' && typeof input.tag === 'string') input.tag = [input.tag];
      let params;
      try {
        params = buildCommand(input);
      } catch (error) {
        return { ok: false, error: { code: 'INVALID_ARGUMENT', message: error.message } };
      }
      const response = await client.requestWithServer('execCommand', params);
      if (!response.ok) return response;
      if (action === 'ui') {
        return { ok: true, result: { result: response.result } };
      }
      // Preserve records collected before a watch failed.
      if (response.result.error !== undefined) return { ok: false, error: response.result };
      return response;
    },
  };
}

export const inspectTools = [
  tool('ui', 'Check an element state now. Returns a boolean in structuredContent.result. Both partial and full visibility count as visible. Use inspect.ui.style for the visible area and reason.',
    sessionArguments({ state: { enum: Object.keys(info.states), description: 'For hidden, the element must exist and be hidden. A missing element returns false.' }, target: locator }), 'state'),
  tool('ui', info.tree + ' Read the root node from structuredContent.result. Set space to target to compare pixel bounds within the container. Pass a node’s meuId (e.g. meuId::12) as target to explore its subtree, inspect its layout or style, capture it or interact with it.', sessionArguments({
    target: locator, space: { enum: ['local', 'parent', 'target', 'window', 'screen'], description: 'Add pixel bounds relative to each node, its parent, the query root, the window or the screen, respectively.' },
    depth: { type: 'integer', minimum: 0, maximum: 64, description: 'Maximum depth (default 3). Use 0 for the root alone.' },
  }, ['target']), 'tree'),
  tool('ui', info.layout + ' Use this to investigate unexpected sizing or spacing. To compare positions within a container, call inspect.ui.tree with the container as target and space set to "target".',
    sessionArguments({ target: locator }), 'layout'),
  tool('ui', info.style + ' For text controls, read text.content, text.fontSize (px) and text.color. Android also reports lineCount and lineWidths after layout. When text.ellipsized is true, compare text.displayedText with text.content. On iOS, check a screenshot for text truncation. Read structuredContent.result.visible (full, partial or none). For partial or none, check visibilityReason. For partial, visibleBounds gives the visible area in screen pixels. To check for overlap, use inspect.ui.screenshot with target and in-window set to true.',
    sessionArguments({ target: locator }), 'style'),
  tool('ui', info.screenshot + ' Read the saved image path from structuredContent.result.filePath.', {
    ...sessionArguments({ target: locator, 'in-window': { type: 'boolean' } }, []),
    dependencies: { 'in-window': ['target'] },
  }, 'screenshot'),
  tool('log', info.log + ' ' + watch, sessionArguments({
    tag: { anyOf: [tag, { type: 'array', minItems: 1, items: tag }], description: info.logTags },
  })),
  tool('method', [info.method, watch, callbackSyntax, jsHelp].join(' '), {
    ...sessionArguments({
      class: { ...identifier, description: 'Fully qualified Android class or Objective-C class name.' },
      method: { ...identifier, description: 'Android method name.' },
      selector: { ...identifier, description: 'Objective-C selector including its prefix, e.g. "- update:".' },
      'argument-types': { type: 'array', items: identifier, description: 'Android parameter types to select an overload; [] selects a no-argument method.' },
      stack,
      'filter-js': { ...identifier, description: info.filter },
      'enter-js': { ...identifier, description: info.enter },
      'leave-js': { ...identifier, description: info.leave + ' For a numeric return value, use export default ({ result }) => ({ count: Number(result) }). After a completed call, read structuredContent.data[0].leave.count from the snapshot.' },
    }, ['class']),
    allOf: [{ oneOf: [{ required: ['method'] }, { required: ['selector'] }] }],
    not: { required: ['selector', 'argument-types'] },
  }),
  tool('source', info.source + ' ' + watch + ' For an empty Android snapshot, check structuredContent.location.status when present: waiting means binding is pending; bound means no matching hit has been recorded yet.', {
    ...sessionArguments({
      file: { ...identifier, description: 'Prefer an absolute source path; relative paths resolve from the MCP server working directory.' },
      line: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
      stack: { ...stack, maximum: 2147483647, description: 'Stack depth (default 0; iOS maximum 256).' },
      condition, capture: { type: 'object', additionalProperties: identifier, description: 'Map output names to Android local names or iOS LLDB expressions. With {"quantity":"count"}, read structuredContent.data[0].capture.quantity after a matching hit.' },
      'capture-js': callbackModule('Android: return a capture mapping at installation. Each entry is a local variable name or a synchronous ({ get }) callback.'),
    }, ['file', 'line']),
    not: { required: ['capture', 'capture-js'] },
  }),
  tool('current', info.current + ' ' + snapshot, sessionArguments({ watchId })),
  tool('stop', info.stop + ' ' + snapshot, sessionArguments({ watchId })),
];
