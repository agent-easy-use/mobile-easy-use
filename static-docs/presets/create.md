# 创建一个项目函数

让 Agent 使用 `meu-presets` 编写项目函数。默认目录为 `.meu/presets/<平台>/<功能>/`。以 Android ApiDemo 为例：

```json
{ "presets": { "directory": ".meu/presets" } }
```

Android 和 iOS 的实现分别放在该目录的 `android/` 和 `ios/` 下。以 Android 为例：

```js
// .meu/presets/android/input-page/index.js
export function isInputPageVisible() {
  return inspect.ui.isVisible(R.id.api_input_root)
}
```

同目录的 `index.d.ts` 描述调用契约：

```ts
export function isInputPageVisible(): Promise<boolean>
```
