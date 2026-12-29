# meu inspect ui

Read UI state, hierarchy, layout, or screenshots.

## Example

```sh
meu inspect ui tree --target R.id.api_main_root
# If the selected node has meuId 12
meu inspect ui visible --target meuId::12
meu drive click --target meuId::12
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `<operation>` (positional) | Required | UI operation. See the results table for options and types. |
| `--target` | Varies | Control ID, temporary `meuId` or path. Omit for a full-window screenshot. Required otherwise. See [Locating elements](../../intro/element.md). |
| `--depth` | Optional | Maximum tree depth (0–64, default 3). |
| `--space` | Optional | `tree` omits `bounds` by default. Include pixel bounds with `local` (node), `parent`, `target` (query root), `window` or `screen`. `layout` defaults to `local` and excludes `target`. |
| `--in-window` | Optional | For targeted screenshots only. Highlight the element in its window. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

| Operation | Field | Type | Description |
| --- | --- | --- | --- |
| exists / visible / hidden / focused / enabled | Operation name, e.g. `visible` | boolean | Whether the target meets the condition. |
| tree | Top-level object | object | Node tree rooted at the target. Each node has a temporary `meuId` for use with `--target` in this session. |
| layout | Top-level object | object | Size and position in the selected coordinate system. |
| screenshot | Top-level object | object | Screenshot metadata including filePath, width, and height. |
