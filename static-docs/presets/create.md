# 创建一个项目函数

将可复用的业务操作写成 ES 模块，按平台和功能放在 `.meu/presets/<平台>/<功能>/` 下。也可以让 Agent 使用 `meu-presets` 创建。下面的 Android 示例把输入页的控件标识封装在一个函数里。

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

在项目根目录新建 `check-input.js`，按相对于该脚本的路径导入函数：

```js
import { isInputPageVisible } from './.meu/presets/android/input-page/index.js'

export default async function () {
  return { visible: await isInputPageVisible() }
}
```

连接 Android ApiDemo 后，运行 `meu exec ./check-input.js`，从 `result.visible` 读取结果。也可以[直接执行 preset 的具名导出](./use.md)来验证函数。
