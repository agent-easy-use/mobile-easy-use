# Android inspect — observe a scene

Observe current UI state or events during a scenario. Select only evidence that answers the question. Read native fields/accessors with [direct Frida](direct-frida.md); there is no inspect.state API.

Examples use illustrative App symbols and targets. Resolve them from the actual App before generating code. Use the SDK globals; do not import SDK internals. The [public declarations](../../../sdk/android/index.d.ts) are authoritative. Code snippets belong inside an async IIFE or exported function, not module initialization.

## log, method and source: shared lifecycle

`await inspect.log.watch(tags)`, `await inspect.method.watch(definition, options?)` and `await inspect.source.watch(definition, options?)` return a session-scoped string watch ID.

- `await inspect.current(watchId)` returns cumulative records without clearing them.
- `await inspect.stop(watchId)` removes the observation and returns final cumulative records. Once removed, the ID expires. Save the final snapshot.
- Both return `{ok, data, error}`: data is a record array, error is null on success or a string on failure. Installation can reject.

Install before the trigger and use bounded business completion. Stop in finally, including when driving fails. Check capture errors: capacity exhaustion or partial evidence cannot prove absence. Keep cleanup diagnostics alongside the primary error.

## Logs

```js
const watchId = await inspect.log.watch(['Checkout', 'Network']);
let final;
try {
  const clicked = await drive.click(R.id.submit);
  if (!clicked.ok) throw new Error(clicked.error.message);
  const ready = await drive.wait(R.id.result, 'visible');
  if (!ready.ok) throw new Error(ready.error.message);
  const progress = await inspect.current(watchId);
  if (!progress.ok) throw new Error(progress.error);
} finally {
  final = await inspect.stop(watchId);
  if (!final.ok) console.error(final.error);
}
if (!final.ok) throw new Error(final.error);
return final.data;
```

Multiple independent TAG subscriptions can coexist. Matching is exact, case-sensitive, without regex. Records contain timestamp, threadId, threadName, tag, level and message. Android observes liblog; level represents log priority. Background work using the same TAG may also appear.

## Method arguments and results

```js
const definition = {
  className: 'com.example.Checkout',
  method: 'priceFor',
  argumentTypes: ['int'],
  filter: quantity => quantity > 0,
};
const watchId = await inspect.method.watch(definition, {
  enter: ({args}) => ({quantity: Number(args[0])}),
  leave: ({result, exception}) => ({
    price: exception ? null : Number(result),
    error: exception ? String(exception) : null,
  }),
  stack: 5,
});
// Trigger and wait, then use current/stop with the lifecycle above.
```

Filters receive positional parameters. Enter receives receiver/args; leave receives receiver/args/result/exception. Both callbacks are synchronous and return Record<string, any>. Stack is a numeric maximum, not boolean. Without options, records still contain callId, timestamp, threadId/threadName, status and durationMs; enter/leave/stack require options. A still-running call may appear in a snapshot. CallId identifies one invocation, not an asynchronous trace.

Java arguments/results use bridge conversion. Original Java exceptions are preserved, with status `threw`. Existing method implementations prevent another method watch/override on that method. Copy needed values in callbacks; explicitly Java.retain/$dispose a borrowed object if needed later. Stop does not dispose user-retained objects.

## Local variables and expressions

For `--file`, file modules, and inline modules, use an absolute Host source path or a path relative to the directory where you run `meu`.

```js
const definition = {
  file: './Checkout.java', line: 42,
  condition: context => context.get('quantity') > 0,
};
const watchId = await inspect.source.watch(definition, {
  capture: { quantity: 'quantity', next: context => context.get('quantity') + 1 },
  stack: 5,
});
// Trigger and wait, then use current/stop with the lifecycle above.
```

Source watches use the server controller to read the Host file. current().location reports waiting or bound and the resolved method signature; conditions are synchronous JS functions receiving context.get(name). Capture maps labels to local names or synchronous context functions. Captures can contain Frida values; project them before Host transport.

Conditions are evaluated before recording. Resolve executable lines and available locals from actual debug information. Without options, records contain hitId, timestamp, threadId/threadName; capture and stack are optional. Code frames use sourceFile/line plus platform-specific method/function information. Stacks describe synchronous ancestry, not complete causal chains.

## UI: direct reads

UI APIs return promises of their value, not watcher-result envelopes. They own main-thread dispatch. Targets follow [drive](drive.md), excluding input coordinates.

| API | Result and meaning |
| --- | --- |
| isExisting/isVisible/isHidden/isFocused/isEnabled(target) | Boolean; missing targets return false, including isHidden |
| tree(target, depth?) | Node with className, native target, bounds, children; default depth 3 |
| layout(target) | Local bounds, unit px, density |
| layoutInParent/layoutInWindow/layoutInScreen(target) | Reference bounds plus targetBounds in that space |
| screenshotWindow() | Current App-window image metadata and Host filePath |
| screenshotElement(target) | Element image metadata and Host filePath |
| screenshotElementInWindow(target, highlight?) | Owning window, highlighted by default; false omits border |

Visibility is geometric, not an occlusion check. Relative layouts do not clip the target. Android layout and image dimensions use physical pixels. Screenshot metadata includes width/height/format/region and capturedAt; capture failures reject.

```js
const target = R.id.result;
const visible = await inspect.ui.isVisible(target);
const layout = await inspect.ui.layoutInWindow(target);
const image = await inspect.ui.screenshotElementInWindow(target);
return {visible, layout, screenshotPath: image.filePath};
```

A tree contains native wrappers; strip them before RPC:

```js
const tree = await inspect.ui.tree(R.id.form, 2);
function plain(node) {
  return {className: node.className, bounds: node.bounds, children: node.children.map(plain)};
}
return plain(tree);
```

Capture before/after checkpoints explicitly. Keep logs, calls, code hits and UI observations identifiable; correlate using known triggers/business identifiers instead of assuming timestamps imply causality. The same observations can feed general Test assertions or the screenshot matchers.
