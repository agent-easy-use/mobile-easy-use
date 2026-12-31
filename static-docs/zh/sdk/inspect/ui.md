# inspect.ui · 界面

`inspect.ui` 读取调用当下的原生界面。可以查询控件状态、遍历子树、测量布局，也可以截取窗口或单个元素。所有方法都返回 Promise，SDK 负责将界面访问调度到主线程。下面是可以放在异步脚本中的调用片段。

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

检查控件的显示属性和几何可见区域。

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

`inspect.ui.tree` 默认返回轻量的控件树。根据层级、类名、标识或文本找到目标节点后，用它的 `meuId` 在同一会话中精确定位该控件。通过 `inspect.ui` 可以检查状态、查看布局或截图，通过 `drive` 可以点击、输入文本或滚动。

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

在控件自身坐标系中读取布局。

### 示例

```js
const { bounds } = await inspect.ui.layout('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `bounds` | 矩形 | 控件自身的边界，包含 x、y、width、height。 |
| `unit` | 'px' | 布局以像素报告。 |
| `density` / `scale` | number | Android 返回 density，用于换算 dp；iOS 返回 scale，用于换算 points。 |

## inspect.ui.layoutInParent {#layoutInParent}

在父视图坐标系中读取布局。

### 示例

```js
const { targetBounds } = await inspect.ui.layoutInParent('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `bounds` | 矩形 | 父视图的边界，包含 x、y、width、height。 |
| `targetBounds` | 矩形 | 控件映射到父视图坐标系后的包围矩形。 |
| `unit` | 'px' | 布局以像素报告。 |
| `density` / `scale` | number | Android 返回 density，用于换算 dp；iOS 返回 scale，用于换算 points。 |

## inspect.ui.layoutInWindow {#layoutInWindow}

在所属窗口坐标系中读取布局。

### 示例

```js
const { targetBounds } = await inspect.ui.layoutInWindow('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `bounds` | 矩形 | 所属窗口的边界，包含 x、y、width、height。 |
| `targetBounds` | 矩形 | 控件映射到所属窗口坐标系后的包围矩形。 |
| `unit` | 'px' | 布局以像素报告。 |
| `density` / `scale` | number | Android 返回 density，用于换算 dp；iOS 返回 scale，用于换算 points。 |

## inspect.ui.layoutInScreen {#layoutInScreen}

在屏幕坐标系中读取布局。

### 示例

```js
const { targetBounds } = await inspect.ui.layoutInScreen('R.id.api_menu_input')
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `bounds` | 矩形 | 屏幕的边界，包含 x、y、width、height。 |
| `targetBounds` | 矩形 | 控件映射到屏幕坐标系后的包围矩形。 |
| `unit` | 'px' | 布局以像素报告。 |
| `density` / `scale` | number | Android 返回 density，用于换算 dp；iOS 返回 scale，用于换算 points。 |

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
