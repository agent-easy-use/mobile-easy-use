# meu inspect ui

读取页面状态、结构、布局或图片。

## 示例

将 `R.id.cart` 换成你 App 中的控件标识。以下以可见的 Android 购物车为例，控件树和布局只展示部分字段。

### 检查是否可见

```sh
meu inspect ui visible --target R.id.cart
```

```json
{"visible":true}
```

### 使用控件树中的临时 ID

```sh
meu inspect ui tree --target R.id.api_main_root
# 假设目标节点的 meuId 为 12
meu inspect ui visible --target meuId::12
meu drive click --target meuId::12
```

### 查看子控件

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

### 查看控件在窗口中的位置和尺寸

```sh
meu inspect ui layout --target R.id.cart --space window
```

```json
{"targetBounds":{"x":24,"y":120,"width":1032,"height":640}}
```

### 截取当前窗口

```sh
meu inspect ui screenshot
```

```json
{"filePath":"/tmp/cart.png","width":1080,"height":2400}
```

打开实际返回的 `filePath` 指向的图片。

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `<operation>`（位置参数） | 必填 | UI 检查操作，支持值及返回类型见返回表。 |
| `--target` | 依操作而定 | 控件标识、临时 `meuId` 或路径。screenshot 可省略以截取窗口，其余操作必填。参见[元素定位](../../intro/element.md)。 |
| `--depth` | 可选 | tree 的最大深度，0–64，默认 3。 |
| `--space` | 可选 | layout 的坐标系：local（默认）、parent、window 或 screen。 |
| `--in-window` | 可选 | 仅用于带 target 的 screenshot；在所属窗口画面中标出元素。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

## 返回值

| 操作 | 返回字段 | 类型 | 说明 |
| --- | --- | --- | --- |
| exists / visible / hidden / focused / enabled | 与操作同名，如 `visible` | boolean | 目标当前是否满足相应状态。 |
| tree | 顶层对象 | object | 以目标元素为根的节点树。每个节点都有临时标识 `meuId`，可在当前会话中用作 `--target`。 |
| layout | 顶层对象 | object | 所选坐标系下的尺寸和位置。 |
| screenshot | 顶层对象 | object | 截图文件信息，含 filePath、width 和 height。 |
