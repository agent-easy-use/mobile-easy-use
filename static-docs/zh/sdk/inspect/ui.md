# inspect.ui · 界面

`inspect.ui` 读取调用当下的原生界面。可以查询控件状态、遍历子树、查看布局和视觉样式，也可以截取窗口或单个元素。所有方法都返回 Promise，SDK 负责将界面访问调度到主线程。下面是可以放在异步脚本中的调用片段。

## inspect.ui.isExisting {#isExisting}

确认指定控件是否还在视图层级中。

### 示例

```js
const matched = await inspect.ui.isExisting('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| 返回值 | boolean | 找到控件时为 true。 未找到目标时返回 false。 |

## inspect.ui.isVisible {#isVisible}

检查控件是否至少有一部分可见。用 [style](#style) 区分完整可见和部分可见，并查看可见区域和原因。

### 示例

```js
const matched = await inspect.ui.isVisible('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| 返回值 | boolean | 控件满足平台的可见性检查时为 true；该检查不判断其他视图的遮挡。 未找到目标时返回 false。 |

## inspect.ui.isHidden {#isHidden}

检查仍能定位到的控件是否隐藏。

### 示例

```js
const matched = await inspect.ui.isHidden('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| 返回值 | boolean | 找到控件但它不可见时为 true。目标已移除时返回 false。 |

## inspect.ui.isFocused {#isFocused}

检查输入焦点，例如输入前确认当前编辑框。

### 示例

```js
const matched = await inspect.ui.isFocused('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| 返回值 | boolean | Android 读取 View 的输入焦点；iOS 判断是否为 first responder。 未找到目标时返回 false。 |

## inspect.ui.isEnabled {#isEnabled}

检查目标是否处于启用状态。

### 示例

```js
const matched = await inspect.ui.isEnabled('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| 返回值 | boolean | Android 读取 isEnabled；iOS 检查用户交互开关，UIControl 还检查 enabled。 未找到目标时返回 false。 |

## inspect.ui.tree {#tree}

`inspect.ui.tree` 默认返回轻量的控件树。根据层级、类名、标识或文本找到目标节点后，用它的 `meuId` 在同一会话中精确定位该控件。通过 `inspect.ui` 可以检查状态、继续查看子树、查询布局和样式或截图，通过 `drive` 可以点击、输入文本或滚动。

### 示例

```js
const root = await inspect.ui.tree('R.id.api_main_root', 2)
const node = root.children[0]
if (node) {
  const target = `meuId::${node.meuId}`
  const layout = await inspect.ui.layout(target)
}
```

要比较多个节点的位置，将第三个参数 `space` 设为 `'target'`。每个节点的 `bounds` 都以查询根节点为参照。

```js
const tree = await inspect.ui.tree('R.id.api_main_root', 2, 'target')
const childBounds = tree.children.map(child => child.bounds)
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |
| `depth` | 可选，范围 0–64，默认 3。根节点深度为 0。 |
| `space` | 可选。支持 `local`（自身）、`parent`（父节点，若无则使用自身）、`target`（查询根节点）、`window`、`screen`。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `meuId` | number | 节点的临时标识。用 `meuId::12` 精确定位该控件实例，见[元素定位](../../intro/element.md#meuid)。 |
| `className` | string | 节点的运行时类名。 |
| `target` | 原生对象 | 当前节点的 View / UIView，可直接交给下一次 UI 查询。 |
| `bounds` | 矩形 | 指定 `space` 后，每个节点会附带该坐标系中的 x、y、width、height，单位为 px。 |
| `children` | 节点数组 | 已遍历的子节点；到达深度上限时也会得到空数组。 |

## inspect.ui.layout {#layout}

查看控件自身的尺寸、边距以及影响其尺寸的布局规则。

当控件的宽高或内容间距与预期不符时，可以用 `layout(target)` 查看实际尺寸，再结合边距和尺寸规则排查原因。可以用控件标识、路径或同一会话中的 `meuId` [定位控件](../../intro/element.md)。

```js
const layout = await inspect.ui.layout('meuId::12')
```

### 与 Tree 配合使用

用 `tree` 查询容器，将 `space` 设为 `'target'`，就能看到各节点相对于容器的位置。下面以第一个子控件为例，从 `bounds` 读取它的位置，再用它的 `meuId` 查询自身的布局详情。

```js
const container = await inspect.ui.tree('R.id.api_main_root', 2, 'target')
const child = container.children[0]
if (child) {
  const { x, y } = child.bounds
  const layout = await inspect.ui.layout(`meuId::${child.meuId}`)
  console.log({ x, y, layout })
}
```

### 返回值

尺寸和边距以像素（`px`）为单位。`width` 和 `height` 表示控件自身的布局尺寸，旋转或缩放后仍保留原值。

| 信息 | Android | iOS |
| --- | --- | --- |
| 控件类型 | `className` | `className` |
| 实际宽高 | `width`、`height` | `width`、`height` |
| 内容边距 | `padding` | `layoutMargins` |
| 尺寸规则 | `layoutParams.width`、`layoutParams.height`、`minWidth`、`minHeight` | — |
| 与实际尺寸不同的宽高 | — | 固有内容尺寸 `intrinsicContentSize` |
| 安全区域 | — | `safeAreaInsets` |
| 单位及换算 | `unit`、`density` | `unit`、`scale` |

尺寸规则、尺寸差异和安全区域信息按实际情况返回。像素值除以 `density` 得到 Android 的 dp，除以 `scale` 得到 iOS 的点。

## inspect.ui.style {#style}

用 `style(target)` 排查控件为什么只显示了一部分、看起来比预期更淡，或者发生了偏移。可以直接传入控件标识、路径或原生控件，也可以使用 [tree](#tree) 返回的临时 `meuId`。找不到目标时抛出 `ELEMENT_NOT_FOUND`。

```js
const style = await inspect.ui.style('meuId::12')
console.log(style.visible)
if (style.visibilityReason) console.log(style.visibilityReason)
if (style.visibleBounds) console.log(style.visibleBounds)
```

### 还有多少区域可见？

| `visible` | 含义 | 补充字段 |
| --- | --- | --- |
| `full` | 控件完整可见 | — |
| `partial` | 控件部分可见 | `visibilityReason`、`visibleBounds` |
| `none` | 控件不可见 | `visibilityReason` |

[isVisible](#isVisible) 对 `full` 和 `partial` 都返回 `true`。可见性判断考虑控件及其父级的显示状态、不透明度和可见范围。如果要确认其他控件的遮挡或复杂形状的裁剪效果，可以查看[窗口截图](#screenshotElementInWindow)。

- `visibilityReason` 给出一个原因，例如控件自身隐藏（`hidden`）、父级隐藏（`ancestorHidden`）、不透明度过低（`transparent`）或超出窗口可见范围（`outsideWindow`）。裁剪原因在 Android 上可显示为 `clipped`，在 iOS 上可显示为 `ancestorClipping`（父级裁剪）。
- `visibleBounds` 表示剩余可见区域。`x`、`y` 是左上角的屏幕坐标，`width`、`height` 是宽高，单位均为 px。要与 [tree](#tree) 中的 `bounds` 比较，请将 `space` 设为 `'screen'`。

### 哪些样式影响了显示效果？

| 字段 | 含义 |
| --- | --- |
| `alpha` | 控件自身的不透明度，0 表示完全透明，1 表示完全不透明。 |
| `effectiveAlpha` | 考虑父级影响后的不透明度，与 `alpha` 不同时返回。 |
| `backgroundColor` | 控件当前的纯色背景，格式为 `#AARRGGBB`。未设置背景时省略，无法读取单一颜色时返回 `null`。 |
| `transform` | 控件当前生效的平移、缩放、旋转等变换。有变换时返回。 |

例如，`alpha` 为 `1`、`effectiveAlpha` 为 `0.5` 时，控件看起来更淡是因为父级降低了整体不透明度。`backgroundColor` 表示控件自身的填充色，画面中的颜色还会受到不透明度和图层叠加的影响。

Android 分别给出平移、缩放、旋转（度）及适用的变换中心。iOS 用二维仿射矩阵表示变换，`tx`、`ty` 表示平移，`a`、`b`、`c`、`d` 共同描述缩放、旋转等效果。距离单位为 px。

结果还包含 `className`、`unit`（`px`）以及 Android 的 `density` 或 iOS 的 `scale`。

### 文字内容和排版

`text` 提供目标控件自身的文本信息。支持 Android `TextView` 及其子类，以及 iOS 的 `UILabel`、有标题的 `UIButton`、`UITextField` 和 `UITextView`。密码输入框省略整个 `text` 对象。

| 字段 | 含义 |
| --- | --- |
| `text.content` | 原始文本。按钮返回当前状态的标题。 |
| `text.fontSize` | 基础字号（px）。iOS 自动缩小文字时，实际绘制的字号可能更小。 |
| `text.color` | 基础文字颜色（`#AARRGGBB`）。富文本的局部样式可能不同。 |

iOS 仅在能获取字体或颜色时返回对应字段，颜色无法表示为单一色值时返回 `null`。

Android 完成排版后还提供以下信息。

| 字段 | 含义 |
| --- | --- |
| `text.lineCount` | 当前排版的行数，包括被父容器裁剪的行。 |
| `text.lineWidths` | 各行的排版宽度（px），包含行尾空白。 |
| `text.ellipsized` | 是否有行实际发生了省略。 |
| `text.displayedText` | 仅在 `ellipsized` 为 `true` 时返回。包含系统的文字转换和省略号，保留显式换行，自动折行处不插入换行符。 |

控件完整可见时，文字仍可能被省略。要核对画面中的文字和遮挡情况，可以结合[窗口截图](#screenshotElementInWindow)查看。

## inspect.ui.screenshotWindow {#screenshotWindow}

保存当前应用窗口的完整画面。

### 示例

```js
const image = await inspect.ui.screenshotWindow()
return { path: image.filePath, width: image.width, height: image.height }
```

### 参数

| 参数 | 说明 |
| --- | --- |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `filePath` | string | 宿主机生成的图像文件路径。 |
| `width`、`height` | number | 输出图像的像素宽高。 |

如需格式、截图区域、标注框、采集时间和绘制方式，使用 `inspect.ui.screenshotWindow({ detailed: true })`。


## inspect.ui.screenshotElement {#screenshotElement}

元素截图从所属窗口画面中裁剪。其他视图如果盖在元素上，裁剪结果中也可能出现遮挡内容。

从窗口画面裁出目标元素的区域。

### 示例

```js
const image = await inspect.ui.screenshotElement('R.id.api_menu_input')
return { path: image.filePath, width: image.width, height: image.height }
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `filePath` | string | 宿主机生成的图像文件路径。 |
| `width`、`height` | number | 输出图像的像素宽高。 |

如需格式、截图区域、标注框、采集时间和绘制方式，使用 `inspect.ui.screenshotElement(target, { detailed: true })`。


## inspect.ui.screenshotElementInWindow {#screenshotElementInWindow}

保存目标所属窗口的画面，并可选择在图中标出目标。

### 示例

```js
const image = await inspect.ui.screenshotElementInWindow('R.id.api_menu_input', true)
return { path: image.filePath, width: image.width, height: image.height }
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |
| `highlight` | 可选 boolean，默认 true。传 false 保存该窗口的原图。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `filePath` | string | 宿主机生成的图像文件路径。 |
| `width`、`height` | number | 输出图像的像素宽高。 |

如需格式、截图区域、标注框、采集时间和绘制方式，使用 `inspect.ui.screenshotElementInWindow(target, true, { detailed: true })`。
