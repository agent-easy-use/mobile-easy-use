# 创建一个项目函数

在应用项目的 `.meu/config.json` 中设置 presets 的基础目录。已有配置时保留其他字段。

```json
{ "presets": { "directory": ".meu/presets" } }
```

Android 和 iOS 的实现分别放在该目录的 `android/` 和 `ios/` 下。以 Android 为例：

```js
// android/input-page/index.js
export function isInputPageVisible() {
  return inspect.ui.isVisible(R.id.api_input_root)
}
```

在同目录的 `index.d.ts` 声明该函数返回 `Promise<boolean>`，然后从平台入口导出：

```js
// android/presets.entry.js
export { isInputPageVisible } from './input-page/index.js'
```
