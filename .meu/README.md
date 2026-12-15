# ApiDemo presets

Android 和 iOS 的项目函数分别位于 `.meu/presets/android/` 和 `.meu/presets/ios/`。

双端都导出三个只读能力：

- `inspectRuntime()`：运行平台、App ID 和集成版本。
- `inspectPageState()`：首页状态及 ApiDemo 的场景、计数等状态。
- `inspectElement(identifier)`：单个控件快照；未找到返回 `null`。
  Android 使用资源名（如 `api_menu_ui`），iOS 使用 accessibility identifier（如 `api.menu.ui`）。

各功能的 `index.d.ts` 说明参数和返回值。在对应的 ApiDemo 会话中，从仓库根目录直接执行，例如：

```sh
meu exec './.meu/presets/android/page-state/index.js#inspectPageState'
```

实现使用公开的 `element.findUiView` 解析控件，再通过 `common.runOnMainThread` 读取原生属性；返回可 JSON 化的数据。控件查找和属性读取是分开的主线程操作，并非原子快照。

旧版本的设备验证记录见 [VALIDATION.md](./VALIDATION.md)。
