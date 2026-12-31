# meu inspect ui

Inspect the current UI. Pass a known identifier or path directly with `--target`, or run `meu inspect ui screenshot` to see the whole window.

| Question | Operation |
| --- | --- |
| Which controls are in a container, what do they display and how do they line up? | `tree`, adding `--space target` to compare positions |
| Does a button exist? Is it visible, hidden, focused or enabled? | `exists`, `visible`, `hidden`, `focused`, `enabled` |
| How large is a control? Which insets and layout rules affect its size? | `layout` |
| Why does a control look clipped, faded or shifted? | `style` |
| How does a control appear in its window? Does another control cover it? | `screenshot --target … --in-window` |

## Target the same control across queries

If you know the submit button’s ID, check its visibility directly.

```sh
meu inspect ui visible --target R.id.submit
```

If several buttons share the same label, explore their container with `tree`. The default lightweight hierarchy lets you find a control by its position in the tree, class name, identifier or text.

```sh
meu inspect ui tree --target R.id.checkout
```

Each node has a temporary `meuId`. If the selected node has `meuId` 12, pass `meuId::12` in the same session to inspect that exact control, explore its subtree or interact with it using `drive`. The ID expires when the control is released, the session ends or the app exits.

```sh
meu inspect ui tree --target meuId::12
meu inspect ui screenshot --target meuId::12
```

## Compare nodes with `--space`

To check whether controls line up, choose their shared container with `--target`. Use `--space target` to compare positions relative to that container, even across different levels of the tree.

```sh
meu inspect ui tree --target R.id.checkout --space target
```

Compare the two nodes’ `bounds.x` values to check whether their left edges line up.

Specifying `--space` adds `bounds` to each node. The fields `x`, `y`, `width` and `height` are in pixels.

| `--space` | Coordinate reference |
| --- | --- |
| `local` | Each node itself, useful for checking its own size |
| `parent` | Each node’s immediate parent. A parentless root uses local coordinates |
| `target` | The control specified by `--target`, useful for comparing positions across levels |
| `window` | The containing window |
| `screen` | The device screen |

If two buttons line up on the left but have different widths, compare their sizes, insets and layout rules. Each `tree` query assigns fresh `meuId` values. Suppose the two buttons have IDs 24 and 25 in this result.

```sh
meu inspect ui layout --target meuId::24
meu inspect ui layout --target meuId::25
```

## Investigate a partly visible button

Even when `visible` returns `true`, only part of the button may be visible. Use `style` to find the visible area and a reason.

```sh
meu inspect ui style --target meuId::24
```

In this excerpt, part of the button extends beyond the visible window. The remaining area is 320 × 48 px and starts at screen coordinates `(32, 0)`.

```json
{
  "visible": "partial",
  "visibilityReason": "outsideWindow",
  "visibleBounds": { "x": 32, "y": 0, "width": 320, "height": 48 }
}
```

If `style` reports `full` but the button still looks cut off, highlight it in a window screenshot to check whether another control covers it.

```sh
meu inspect ui screenshot --target meuId::24 --in-window
```

## Why is the title cut off when the whole button is visible?

`visible` describes the control itself. A fully visible button can still have too little space for its title. Use `style` to compare the source with the text after layout.

```sh
meu inspect ui style --target R.id.submit
```

For example, the Android `text` object can include these fields.

```json
{
  "content": "Submit your order",
  "ellipsized": true,
  "displayedText": "Submit your…"
}
```

Compare `text.fontSize` and `text.lineWidths` with the width and padding from `layout` to investigate how much room the title has. On iOS, run `meu inspect ui screenshot --target R.id.submit` and compare the image with `text.content`.

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `<operation>` (positional) | Required | UI operation. See the results table for options and types. |
| `--target` | Varies | Control ID, temporary `meuId` or path. Omit for a full-window screenshot. Required otherwise. See [Locating elements](../../intro/element.md). |
| `--depth` | Optional | Maximum tree depth (0–64, default 3). |
| `--space` | Optional | Choose one of the five coordinate systems above for `tree`. |
| `--in-window` | Optional | For targeted screenshots only. Highlight the element in its window. |
| `--session` | Optional | Session ID. Omit if exactly one session is ready. |

## Return value

| Operation | Field | Type | Description |
| --- | --- | --- | --- |
| exists / visible / hidden / focused / enabled | Operation name, e.g. `visible` | boolean | Whether the target meets the condition. |
| tree | Top-level object | object | Node tree rooted at the target. Each node has a temporary `meuId` for use with `--target` in this session. |
| [layout](../../sdk/inspect/ui.md#layout) | Top-level object | object | Inspect a control’s size, insets, and the layout rules that affect its size. |
| [style](../../sdk/inspect/ui.md#style) | Top-level object | object | Inspect visibility, visible bounds, opacity, background color, transforms and text styles. |
| screenshot | Top-level object | object | Screenshot metadata including filePath, width, and height. |
