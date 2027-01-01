# 元素定位

要点击搜索框旁边的「提交」按钮，先看它有没有稳定的控件标识。有标识就直接用；多个区域都有同名按钮时，先定位搜索框所在的容器，再在容器内找按钮。只有已知触点、又只需要执行手势时，才用屏幕坐标。

## 如何选择目标

| 目标形式 | Android 示例 | iOS 示例 | 可用于 |
| --- | --- | --- | --- |
| 控件标识 | `R.id.search_submit` | `search.submit` | 手势、等待、UI 检查 |
| 临时标识 | `meuId::12` | `meuId::12` | 手势、等待、UI 检查 |
| 查找路径 | `["id::R.id.search_panel","text::提交"]` | `["identifier::search.panel","label::提交"]` | 手势、等待、UI 检查 |
| 屏幕坐标 | `{"x":540,"y":900}`，物理像素 | `{"x":180,"y":320}`，points | 点击、长按、输入、滚动 |

Android 应用资源使用 `R.id.search_submit`（对应布局中的 `@+id/search_submit`），系统资源使用 `android.R.id.content` 等系统 ID。iOS 的原生控件标识对应 UIView 的 `accessibilityIdentifier`。如果只知道读屏标签，使用路径里的 `label::`。

坐标描述的是屏幕位置。它无法回答“按钮是否存在”，因此 `drive wait`、`inspect ui` 的元素检查和元素截图都需要标识或路径。截取整个窗口可以省略目标。

## 用临时标识 meuId 定位控件 {#meuid}

先查询父容器的 UI 树，根据层级、标识或文本找到目标节点。即使多个控件的属性相同，也可以用 `meuId` 精确定位其中一个。假设该节点的 `meuId` 为 `12`，将 `meuId::12` 作为独立的 `target` 字符串传给 `inspect.ui` 或 `drive`，即可查看该控件的布局或点击它。

```sh
meu inspect ui tree --target R.id.search_panel
meu inspect ui layout --target meuId::12
meu drive click --target meuId::12
```

同一会话中，同一个控件实例的 `meuId` 保持不变。列表复用控件时，显示的数据可能变化。控件实例被释放、会话结束或应用退出后，`meuId` 失效。需要长期复用的脚本，请使用稳定的资源名、无障碍标识符或路径。

## 页面上可见，但找不到控件

先检查目标在原生 View 或 UIView 层级中是否有对应节点。Compose 的 `testTag`、SwiftUI 的辅助功能元素和虚拟节点可能仅存在于各自的语义树中。可以先定位已有标识的原生父容器，读取其 UI 子树。

如果能找到原生控件但缺少稳定标识，Android 优先复用或补充资源 ID，保留业务逻辑使用的 View tag；iOS 可以设置 `accessibilityIdentifier`，保留面向用户的读屏标签。

## 路径如何查找

路径是一个非空数组，按从外到内的顺序执行。以 `["identifier::search.panel","label::提交"]` 为例：

1. 在当前窗口查找第一个标识为 `search.panel` 的 UIView。
2. 把这个面板作为新的查找起点，在它自身及其子树中寻找第一个标签为「提交」的 UIView。
3. 如果选中的面板里没有匹配项，查找在这里结束。即使另一个面板有「提交」按钮，也不会回溯过去。

Android 从具有输入焦点的窗口根视图开始；iOS 优先从 key window 开始。路径可以跳过中间层级，因此通常只需写能区分目标的容器和控件。

| 平台 | 路径步骤 | 匹配规则 |
| --- | --- | --- |
| Android | `id::R.id.search_panel` | 按资源 ID 查找，也接受 `id::android.R.id.content` 或 `id::<正整数资源ID>` |
| Android | `text::提交` | 使用 Android 的文本查找，可能匹配包含该文本的控件 |
| Android | `tag::submit` | 匹配 View 上的字符串 tag |
| Android | `class::android.widget.Button` | 按完整运行时类名查找，包含子类 |
| iOS | `identifier::search.panel` | 精确匹配 accessibilityIdentifier，区分大小写 |
| iOS | `label::提交` | 精确匹配 accessibilityLabel，区分大小写 |
| iOS | `class::UIButton` | 按运行时类名查找，包含子类 |

iOS 路径遍历原生 UIView 层级。对于没有对应 UIView 的虚拟无障碍元素，仅有读屏标签也可能查不到。

## 从确认目标到执行点击

下面以 Android 搜索面板为例，标识和文本请换成应用中的实际值。先查看面板的控件树，再用同一路径确认可见性并点击：

```sh
meu inspect ui tree --target R.id.search_panel --depth 3
meu inspect ui visible --target '["id::R.id.search_panel","text::提交"]'
meu drive click --target '["id::R.id.search_panel","text::提交"]'
```

CLI 中数组和坐标对象都要作为一个参数传入，示例用 shell 单引号保护 JSON。MCP 直接传 JSON 值，例如用 `drive.click` 工具点击 iOS 上同一业务位置：

```json
{
  "target": ["identifier::search.panel", "label::提交"]
}
```

如果页面刚刚切换，先用 `drive wait --state visible` 等待目标出现。等待会在每次检查时重新定位控件。如果选中了另一个同名按钮，可用 `inspect ui screenshot --target … --in-window` 查看命中位置，再缩小父容器范围。

## 在 SDK 脚本中获取原生控件

只需点击或检查时，直接把标识或路径传给 `drive`、`inspect.ui`。如果还需要原生对象，可在应用内运行的脚本中调用 `element.findUiView`。例如，下面的函数接收参数 `{"target":"search.submit"}`，返回 iOS 控件是否存在：

```js
export default async function({ target }) {
  const view = await element.findUiView(target)
  return { found: view !== null }
}
```

找到时，Android 返回原生 View 的 Java 包装对象，iOS 返回 UIView 的 Objective-C 包装对象；有效查询未命中时返回 null。Android 脚本还接受数值资源 ID，并可在路径中放入同步 getter，由它根据当前 View 返回下一步的 View。通过 CLI 或 MCP 传定位参数时使用表中的字符串、路径或坐标，原生对象和 getter 留在脚本内使用。
