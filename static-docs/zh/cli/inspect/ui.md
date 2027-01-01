# meu inspect ui

查看应用当前的 UI。已知控件标识或路径时，可以直接用 `--target` 查询。想了解整个窗口的显示效果时，运行 `meu inspect ui screenshot`。

| 想了解什么 | 使用哪个命令 |
| --- | --- |
| 容器中有哪些控件、显示了什么内容、彼此如何排列？ | `tree`，比较位置时加 `--space target` |
| 按钮是否存在、可见、隐藏、获得焦点或已启用？ | `exists`、`visible`、`hidden`、`focused`、`enabled` |
| 控件有多大？哪些边距和布局规则影响了它的尺寸？ | `layout` |
| 控件为什么只显示了一部分、看起来很淡或发生了偏移？ | `style` |
| 控件在窗口中是什么样子？有其他控件挡住它吗？ | `screenshot --target … --in-window` |

## 定位同一个控件

已知提交按钮的标识，可以直接检查它是否可见。

```sh
meu inspect ui visible --target R.id.submit
```

```json
{"visible":true}
```

如果多个按钮显示相同的文字，可以用 `tree` 查看它们所在的容器。默认返回轻量的控件树，便于根据层级、类名、标识和文本找到目标。

```sh
meu inspect ui tree --target R.id.checkout --depth 1
```

```json
{
  "className": "android.widget.LinearLayout",
  "meuId": 11,
  "children": [
    { "className": "android.widget.Button", "meuId": 12, "text": "Submit", "children": [] }
  ]
}
```

每个节点都带有临时标识 `meuId`。上例中按钮的 `meuId` 为 `12`，在同一会话中就可以用 `meuId::12` 精确查询这个控件、继续查看它的子树，或通过 `drive` 操作它。控件被释放、会话结束或应用退出后，标识失效。

```sh
meu inspect ui tree --target meuId::12
meu inspect ui screenshot --target meuId::12
```

## 用 `--space` 比较多个节点

要检查控件是否对齐，用 `--target` 指定它们共同的容器，再用 `--space target` 查看各节点相对于该容器的位置。即使控件分属不同层级，也可以直接比较它们的坐标。

```sh
meu inspect ui tree --target R.id.checkout --space target
```

下面是其中一个按钮的部分返回字段。

```json
{"meuId":24,"bounds":{"x":24,"y":120,"width":320,"height":96}}
```

比较两个节点的 `bounds.x`，就能判断左边缘是否对齐。

指定 `--space` 后，每个节点会额外返回 `bounds`，其中 `x`、`y`、`width`、`height` 的单位都是 px。

| `--space` | 坐标参照 |
| --- | --- |
| `local` | 各节点自身，适合查看自身尺寸 |
| `parent` | 各节点的直接父视图。根节点没有父视图时使用自身坐标 |
| `target` | 本次 `--target` 指定的控件，适合跨层级比较位置 |
| `window` | 控件所在窗口 |
| `screen` | 设备屏幕 |

如果两个按钮的左边缘对齐、宽度却不同，可以对照它们的实际尺寸、内容边距和布局规则。每次查询 `tree` 都会分配新的 `meuId`，假设这次返回的两个按钮的标识分别为 `24` 和 `25`。

```sh
meu inspect ui layout --target meuId::24
meu inspect ui layout --target meuId::25
```

## 排查按钮只显示了一部分的原因

即使 `visible` 返回 `true`，按钮也可能只有一部分可见。用 `style` 查看可见区域和原因。

```sh
meu inspect ui style --target meuId::24
```

例如，下面这组字段表示按钮的一部分超出了窗口的可见范围，剩下的区域宽 320 px、高 48 px，左上角位于屏幕坐标 `(32, 0)`。

```json
{
  "visible": "partial",
  "visibilityReason": "outsideWindow",
  "visibleBounds": { "x": 32, "y": 0, "width": 320, "height": 48 }
}
```

如果 `style` 返回 `full`，按钮看起来却仍然不完整，可以在窗口截图中标出按钮，确认是否有其他控件遮挡。

```sh
meu inspect ui screenshot --target meuId::24 --in-window
```

## 截取当前窗口

```sh
meu inspect ui screenshot
```

```json
{"filePath":"/tmp/cart.png","screenX":0,"screenY":0,"width":1080,"height":2400}
```

打开实际返回的 `filePath` 指向的图片。

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `<operation>`（位置参数） | 必填 | UI 检查操作，支持值及返回类型见返回表。 |
| `--target` | 依操作而定 | 控件标识、临时 `meuId` 或路径。screenshot 可省略以截取窗口，其余操作必填。参见[元素定位](../../intro/element.md)。 |
| `--depth` | 可选 | tree 的最大深度，0–64，默认 3。 |
| `--space` | 可选 | 为 `tree` 选择上表中的一种坐标系。 |
| `--in-window` | 可选 | 仅用于带 target 的 screenshot；在所属窗口画面中标出元素。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

## 返回值

| 操作 | 返回字段 | 类型 | 说明 |
| --- | --- | --- | --- |
| exists / visible / hidden / focused / enabled | 与操作同名，如 `visible` | boolean | 目标当前是否满足相应状态。 |
| tree | 顶层对象 | object | 以目标元素为根的节点树。每个节点都有临时标识 `meuId`，可在当前会话中用作 `--target`。 |
| [layout](../../sdk/inspect/ui.md#layout) | 顶层对象 | object | 查看控件自身的尺寸、边距以及影响其尺寸的布局规则。 |
| [style](../../sdk/inspect/ui.md#style) | 顶层对象 | object | 查看控件的可见状态、可见区域、不透明度、背景色、视觉变换、文本样式和图片缩放信息。 |
| screenshot | 顶层对象 | object | `filePath` 为截图路径，`screenX`、`screenY` 为截图左上角的屏幕坐标，`width`、`height` 为图片宽高。坐标和尺寸单位为 px。仅高亮时返回 `highlight: true`。 |
