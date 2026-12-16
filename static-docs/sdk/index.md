# SDK · In-app scripts

## When to use it

Combine taps, UI checks, and app results in an ES module using one session. Run it with [CLI exec](../cli/exec.md) or [MCP exec](../mcp/exec.md).

## Example

Open the Android ApiDemo home screen, save this as `open-input.js`, and run `meu exec ./open-input.js`.

```js
export default async function() {
  const click = await drive.click('R.id.api_menu_input')
  if (!click.ok) return click
  return await drive.wait('R.id.api_input_root', 'visible')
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
| [drive](./drive/) | Action result. Check `ok` first. |
| [inspect](./inspect/) | UI queries return values directly. Watches return a session-scoped watchId. |
| [override](./override/) | Returns overrideId. Remove with override.remove(overrideId). |

## Notes

Use JavaScript names such as `drive.longPress`. Keep native objects inside the app. Pass watchId and overrideId across commands and return booleans, counts, strings, or plain objects. Use the installed package’s platform declarations in `sdk/android/index.d.ts` or `sdk/ios/index.d.ts`.
