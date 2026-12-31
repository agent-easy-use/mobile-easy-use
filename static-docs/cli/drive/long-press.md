# meu drive long-press

Press and hold a control or position.

## Example

```sh
meu drive long-press --target R.id.cart_item
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--target` | Required | Control ID, lookup path, or screen coordinates. See [Locating elements](../../intro/element.md). |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

Success returns `{"ok":true}`. On failure, read the code and message in `error`.
