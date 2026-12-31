# meu inspect ui

Read UI state, hierarchy, layout, style, or screenshots.

## Find a control and inspect it

By default, `tree` returns a lightweight hierarchy. Use class names, identifiers and text to find the control you want and read its temporary `meuId`.

```sh
meu inspect ui tree --target R.id.api_main_root
```

If the selected node has `meuId` 12, use `meuId::12` in the same session to target that exact control, even when several controls share the same text. You can check its state, inspect its layout, capture a screenshot, click, enter text or scroll.

```sh
# Check the selected control’s size, insets, and layout rules
meu inspect ui layout --target meuId::12

# Check the control’s transform and clipping settings
meu inspect ui style --target meuId::12

# See how the control looks
meu inspect ui screenshot --target meuId::12
```

## Compare nodes with `--space`

To check whether controls line up, choose their shared container with `--target`. Use `--space target` to compare positions relative to that container, even across different levels of the tree.

```sh
meu inspect ui tree --target R.id.api_main_root --space target
```

Find the node with `meuId` 12 in the result. Compare its `bounds.x` with another node’s to check whether their left edges line up.

Specifying `--space` adds `bounds` to each node. The fields `x`, `y`, `width` and `height` are in pixels.

| `--space` | Coordinate reference |
| --- | --- |
| `local` | Each node itself, useful for checking its own size |
| `parent` | Each node’s immediate parent. A parentless root uses local coordinates |
| `target` | The control specified by `--target`, useful for comparing positions across levels |
| `window` | The containing window |
| `screen` | The device screen |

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
| [style](../../sdk/inspect/ui.md#style) | Top-level object | object | Inspect a control’s translation, scale, rotation, and clipping settings. |
| screenshot | Top-level object | object | Screenshot metadata including filePath, width, and height. |
