# meu inspect ui

Read UI state, hierarchy, layout, or screenshots.

## Example

Replace `R.id.cart` with a control ID from your app. The examples show a visible Android cart and selected fields from its tree and layout.

### Check visibility

```sh
meu inspect ui visible --target R.id.cart
```

```json
{"visible":true}
```

### Use a temporary ID from the UI tree

```sh
meu inspect ui tree --target R.id.api_main_root
# If the selected node has meuId 12
meu inspect ui visible --target meuId::12
meu drive click --target meuId::12
```

### Find child controls

```sh
meu inspect ui tree --target R.id.cart --depth 1
```

```json
{
  "className": "android.widget.LinearLayout",
  "children": [
    {
      "className": "android.widget.TextView"
    }
  ]
}
```

### Measure the control in the window

```sh
meu inspect ui layout --target R.id.cart --space window
```

```json
{"targetBounds":{"x":24,"y":120,"width":1032,"height":640}}
```

### Capture the window

```sh
meu inspect ui screenshot
```

```json
{"filePath":"/tmp/cart.png","width":1080,"height":2400}
```

Open the image at the returned `filePath`.

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `<operation>` (positional) | Required | UI operation. See the results table for options and types. |
| `--target` | Varies | Control ID, temporary `meuId` or path. Omit for a full-window screenshot. Required otherwise. See [Locating elements](../../intro/element.md). |
| `--depth` | Optional | Maximum tree depth (0–64, default 3). |
| `--space` | Optional | Layout coordinates (local by default, parent, window, or screen). |
| `--in-window` | Optional | For targeted screenshots only. Highlight the element in its window. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

| Operation | Field | Type | Description |
| --- | --- | --- | --- |
| exists / visible / hidden / focused / enabled | Operation name, e.g. `visible` | boolean | Whether the target meets the condition. |
| tree | Top-level object | object | Node tree rooted at the target. Each node has a temporary `meuId` for use with `--target` in this session. |
| layout | Top-level object | object | Size and position in the selected coordinate system. |
| screenshot | Top-level object | object | Screenshot metadata including filePath, width, and height. |
