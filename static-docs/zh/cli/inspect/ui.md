# meu inspect ui

读取页面状态、结构、布局或图片。

## 示例

```sh
meu inspect ui tree --target R.id.api_main_root
# 假设目标节点的 meuId 为 12
meu inspect ui visible --target meuId::12
meu drive click --target meuId::12
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `<operation>`（位置参数） | 必填 | UI 检查操作，支持值及返回类型见返回表。 |
| `--target` | 依操作而定 | 控件标识、临时 `meuId` 或路径。screenshot 可省略以截取窗口，其余操作必填。参见[元素定位](../../intro/element.md)。 |
| `--depth` | 可选 | tree 的最大深度，0–64，默认 3。 |
| `--space` | 可选 | `tree` 默认省略 `bounds`。指定 `local`（自身）、`parent`（父节点）、`target`（查询根节点）、`window` 或 `screen` 可追加像素坐标和尺寸。`layout` 默认使用 `local`，不支持 `target`。 |
| `--in-window` | 可选 | 仅用于带 target 的 screenshot；在所属窗口画面中标出元素。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

## 返回值

| 操作 | 返回字段 | 类型 | 说明 |
| --- | --- | --- | --- |
| exists / visible / hidden / focused / enabled | 与操作同名，如 `visible` | boolean | 目标当前是否满足相应状态。 |
| tree | 顶层对象 | object | 以目标元素为根的节点树。每个节点都有临时标识 `meuId`，可在当前会话中用作 `--target`。 |
| layout | 顶层对象 | object | 所选坐标系下的尺寸和位置。 |
| screenshot | 顶层对象 | object | 截图文件信息，含 filePath、width 和 height。 |
