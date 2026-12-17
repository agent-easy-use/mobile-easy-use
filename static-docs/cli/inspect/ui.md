# meu inspect ui

Read UI state, hierarchy, layout, or screenshots.

## Example

```sh
meu inspect ui visible --target R.id.api_input_root
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `<operation>` (positional) | Required | UI operation. See the results table for options and types. |
| `--target` | Varies | Control ID or path. Omit for a full-window screenshot. Required otherwise. See [Locating elements](../../intro/element.md). |
| `--depth` | Optional | Maximum tree depth (0–64, default 3). |
| `--space` | Optional | Layout coordinates (local by default, parent, window, or screen). |
| `--in-window` | Optional | For targeted screenshots only. Highlight the element in its window. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Operation | Field | Type | Description |
| --- | --- | --- | --- |
| exists / visible / hidden / focused / enabled | Operation name, e.g. `visible` | boolean | Whether the target meets the condition. |
| tree | Top-level object | object | Node tree rooted at the target. |
| layout | Top-level object | object | Size and position in the selected coordinate system. |
| screenshot | Top-level object | object | Screenshot metadata including filePath, width, and height. |
