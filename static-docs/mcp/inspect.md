# inspect

Read the current UI or start a watch to capture subsequent events.

Specify `session` unless exactly one session is ready. For scripts, see [SDK · inspect](../sdk/inspect/).

## Immediate UI queries {#ui}

| Tool | Example arguments | Successful `structuredContent.result` |
| --- | --- | --- |
| `inspect.ui.state` | `{"state":"visible","target":"R.id.checkout"}` | Boolean for exists, visible, hidden, focused, or enabled. Hidden requires an existing invisible element. |
| `inspect.ui.tree` | `{"target":"R.id.checkout","depth":2}` | A lightweight hierarchy. Each view instance keeps its `meuId` throughout the session. Depth defaults to 3 (0–64). |
| `inspect.ui.layout` | `{"target":"meuId::12"}` | Inspect a control’s size, insets, and the layout rules that affect its size. |
| [`inspect.ui.style`](../sdk/inspect/ui.md#style) | `{"target":"meuId::12"}` | Inspect visibility, visible bounds, opacity, background color, transforms, text styles and image scaling. For `partial` or `none`, check `visibilityReason`. For `partial`, `visibleBounds` gives the visible area in screen pixels. |
| `inspect.ui.screenshot` | `{}` or `{"target":"R.id.checkout","in-window":true}` | File path, screen origin (`screenX`, `screenY`) and image dimensions (`width`, `height`). Omit `target` for the window or supply it to crop a control. Add `in-window` to mark it in its window. Only marked images include `highlight: true`. All coordinates and sizes are in pixels. |

Pass a known identifier or path directly as `target`, or read a node’s `meuId` from `inspect.ui.tree`. Pass `{"target":"meuId::12"}` in the same session to explore that node’s subtree, inspect its layout or style, or click it with `drive.click`. See [Locating elements](../intro/element.md).

When `inspect.ui.state` returns `true` for `visible`, use `inspect.ui.style` to distinguish full from partial visibility. To check for overlap, call `inspect.ui.screenshot` with `{"target":"meuId::12","in-window":true}`.

To compare nodes, call `inspect.ui.tree` with `{"target":"R.id.checkout","depth":2,"space":"target"}`. Each node includes pixel `bounds` relative to `R.id.checkout`. The other supported spaces are `local`, `parent`, `window` and `screen`.

## Watches

Start `inspect.log`, `inspect.method` or `inspect.source` before triggering the action. Example `structuredContent`

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

Trigger the action. Pass the returned ID to `inspect.current` for a running snapshot or `inspect.stop` for the final records in the same session. For example, after checkout, `inspect.stop` might return this excerpt from `structuredContent`.

```json
{"data":[{"tag":"Checkout","message":"started"}]}
```

Check `isError`. A failed capture may still include partial records.

## inspect.log {#log}

Collect new logs by tag.

```json
{"tag":"Checkout"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `tag` | Required | Exact Android tag or iOS NSLog tag prefix. Pass a string or nonempty array. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.watchId` | string | Watch ID in this session. Use inspect.current for snapshots and inspect.stop to finish. |

| Platform and language | App source | Tag source |
| --- | --- | --- |
| Android · Java | `Log.d("Checkout", "started");` | First argument to `Log.d` |
| iOS · Objective-C | `NSLog(@"[Checkout] started");` | Leading `[Checkout]` in the message |
| iOS · Swift | `NSLog("[Checkout] started")` | Leading `[Checkout]` in the message |

Pass `{"tag":"Checkout"}` for all three examples.

[Callback modules](../cli/exec.md#callback-modules) accept synchronous inline modules such as `export default () => true` or paths such as `./hooks.js` and `./hooks.js#functionName`.

## inspect.method {#method}

Record calls to a method.

```json
{"class":"CartViewController","selector":"- refresh:"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `class` | Required | Fully qualified Java class name on Android or Objective-C class name on iOS. |
| `method` | Required on Android | Java method name. Omit the iOS selector. |
| `argument-types` | Optional | Argument types selecting an Android overload. Use an empty array for no arguments. |
| `selector` | Required on iOS | Objective-C selector with instance or class prefix, e.g. `- refresh:`. |
| `stack` | Optional | Stack depth to capture (nonnegative integer, default 0). |
| `filter-js` | Optional | Callback module receiving the original arguments. Return true to process the call. |
| `enter-js` | Optional | Callback module receiving `{ receiver, args }` and returning a JSON object of fields to record. |
| `leave-js` | Optional | Callback module receiving `{ receiver, args, result, exception }` and returning a JSON object of fields to record. On iOS, `exception` is `undefined`. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.watchId` | string | Watch ID in this session. Use inspect.current for snapshots and inspect.stop to finish. |

## inspect.source {#source}

Choose an executable line after the variable is initialized. Each hit records the time and thread. You can also capture local variables and the call stack.

```json
{"file":"./Cart.java","line":42,"capture":{"quantity":"count"}}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `file` | Required | Local source path matching the current build. |
| `line` | Required | One-based source line number. |
| `condition-js` | Optional | Return a boolean synchronously, e.g. `export default ({ get }) => get("count") > 0`. |
| `stack` | Optional | Stack depth to capture (nonnegative integer, default 0, maximum 256 on iOS). |
| `capture` | At most one | Object mapping output fields to local variable names. |
| `capture-js` | At most one | Callback module. A zero-argument function returns a capture map at installation. Each entry is a local name or synchronous function evaluated on hit. Excludes `capture`. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.watchId` | string | Watch ID in this session. Use inspect.current for snapshots and inspect.stop to finish. |

## inspect.current {#current}

Read cumulative records and keep watching.

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `watchId` | Required | Watch ID from this session. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.data` | array | Cumulative records, possibly partial on failure. |
| `structuredContent.error` | string | Present only when collection fails. |

## inspect.stop {#stop}

Stop the watch and read final records.

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

**Parameters**

| Parameter | Requirement | Description |
| --- | --- | --- |
| `watchId` | Required | Watch ID from this session. |
| `session` | Optional | Session ID. Omit if exactly one session is ready. |

**Result**

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.data` | array | Cumulative records, possibly partial on failure. |
| `structuredContent.error` | string | Present only when collection fails. |
