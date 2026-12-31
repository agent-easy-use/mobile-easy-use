# meu inspect ui

读取页面状态、结构、布局、样式或截图。

## 先找控件，再查看详情

`tree` 默认返回轻量的控件树。你可以根据层级、类名、控件标识和文本找到目标节点，读取它的临时标识 `meuId`。

```sh
meu inspect ui tree --target R.id.api_main_root
```

假设目标节点的 `meuId` 是 `12`。即使多个控件显示相同的文本，也能在同一会话中用 `meuId::12` 精确定位该控件，检查状态、查看布局、截图，或执行点击、输入、滚动等操作。

```sh
# 查看选中控件的尺寸、边距和布局规则
meu inspect ui layout --target meuId::12

# 查看控件的可见程度和样式
meu inspect ui style --target meuId::12

# 查看这个控件的实际画面
meu inspect ui screenshot --target meuId::12
```

## 用 `--space` 比较多个节点

要检查控件是否对齐，用 `--target` 指定它们共同的容器，再用 `--space target` 查看各节点相对于该容器的位置。即使控件分属不同层级，也可以直接比较它们的坐标。

```sh
meu inspect ui tree --target R.id.api_main_root --space target
```

在结果中找到 `meuId` 为 `12` 的节点。比较它和其他节点的 `bounds.x`，就能判断左边缘是否对齐。

指定 `--space` 后，每个节点会额外返回 `bounds`，其中 `x`、`y`、`width`、`height` 的单位都是 px。

| `--space` | 坐标参照 |
| --- | --- |
| `local` | 各节点自身，适合查看自身尺寸 |
| `parent` | 各节点的直接父视图。根节点没有父视图时使用自身坐标 |
| `target` | 本次 `--target` 指定的控件，适合跨层级比较位置 |
| `window` | 控件所在窗口 |
| `screen` | 设备屏幕 |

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
| [style](../../sdk/inspect/ui.md#style) | 顶层对象 | object | 查看控件的可见程度、透明度、背景色和视觉变换。 |
| screenshot | 顶层对象 | object | 截图文件信息，含 filePath、width 和 height。 |
