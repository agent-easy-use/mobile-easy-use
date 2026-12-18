# SDK · In-app scripts

## When to use it

Combine taps, UI checks, and app results in an ES module using one session. Run it with [CLI exec](../cli/exec.md) or [MCP exec](../mcp/exec.md).

## Example

Open the Android ApiDemo home screen, save this as `open-input.js`, and run `meu exec ./open-input.js`.

```js
export default async function() {
  await drive.click('R.id.api_menu_input')
  await drive.wait('R.id.api_input_root', 'visible')
  return true
}
```

## Parameters

| Entry point | Input |
| --- | --- |
| [drive](./drive/) | Control and gesture parameters or wait condition |
| [inspect](./inspect/) | UI target, tag, method, or source location |
| [override](./override/) | Method, field, or source location and replacement |

## Return value

| Entry point | Result |
| --- | --- |
| [drive](./drive/) | Resolves to undefined on success. Rejects on failure. |
| [inspect](./inspect/) | UI queries return values directly. Watches return a session-scoped watchId. |
| [override](./override/) | Returns overrideId. Remove with override.remove(overrideId). |

## Migrating existing scripts

- **Actions and waits**. Await `drive.click(target)` or `drive.wait(target, 'visible')` directly. Remove checks of the returned `ok` flag. To recover from a failure, catch the error and check its `code` and `message`.
- **Watches**. Both `inspect.current(id)` and `inspect.stop(id)` return a [log](./inspect/log.md), [method](./inspect/method.md), or [source](./inspect/source.md) snapshot. Successful reads contain `data` and any available source binding status. On capture failure, check `error` and keep any partial records. Every record includes `timestamp`, `threadId`, and `threadName`.
- **Screenshots**. The default result contains only file path, width, and height. Use `inspect.ui.screenshotWindow({ detailed: true })` for capture bounds and other metadata.

These changes apply to in-app JavaScript, including scripts run with `meu exec`. Built-in CLI commands and MCP tools keep their existing response formats.

## Notes

Use JavaScript names such as `drive.longPress`. Keep native objects inside the app. Pass watchId and overrideId across commands and return booleans, counts, strings, or plain objects. Use the installed package’s platform declarations in `sdk/android/index.d.ts` or `sdk/ios/index.d.ts`.
