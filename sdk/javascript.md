# MEU JavaScript 编写指南

**大多数任务用 MEU 提供的 API 就能完成。** 操作界面用 `drive`，读取界面或观察方法调用用 `inspect`，临时改变方法返回值用 `override`。需要定制某个步骤时，可以在同一个脚本里使用 Frida API。例如，用 MEU 点击按钮，再通过 Android 的 `Java` 或 iOS 的 `ObjC` 调用 App 已有的业务方法，读取操作后的业务状态。

下面的脚本只用 MEU 检查控件是否可见。通过 CLI 或 MCP 传入 `{"target":"R.id.api_menu_input"}`，即可检查 Android ApiDemo 的输入页按钮；在 iOS 上传入对应控件的 accessibility identifier 即可。

```js
export default async function ({ target }) {
  const visible = await inspect.ui.isVisible(target)
  return { target, visible }
}
```

## 模块和函数

脚本在 Frida JavaScript 环境中运行，使用 ES6 模块语法（`import` / `export`），不能直接导入 `node:fs` 等 Node.js 模块。

## MEU 提供的 API

| 要做什么 | JavaScript 入口 | 调用时注意 |
| --- | --- | --- |
| 操作界面、等待页面 | `drive.click`、`longPress`、`input`、`scroll`、`wait`、`waitUntil`，均位于 `drive` | 等待 Promise，并检查动作结果的 `ok`。 |
| 读取控件状态、布局、截图 | `inspect.ui.isVisible(target)`、`tree(target)`、`layout(target)`、`screenshotWindow()` 等，均位于 `inspect.ui` | 按方法直接取得布尔值、节点树、布局或截图结果。 |
| 观察日志、方法、源码位置 | `inspect.log.watch`、`inspect.method.watch`、`inspect.source.watch` | `await watch(...)` 得到观察对象，`await watcher.current()` 读取累计记录，`await watcher.stop()` 结束并取最终快照。 |
| 临时改变方法结果、字段或源码行行为 | `override.method`、`override.field`、`override.source` | 安装后得到异步移除函数。在 `finally` 中 `await remove()`。字段和源码位置的参数按平台选择。 |
| 获取原生控件、执行 UI 线程操作 | `element.findUiView(target)`、`common.runOnMainThread(fn)` | 需要直接调用原生控件方法时使用。 |

完整签名可在安装包的 `sdk/android/index.d.ts` 和 `sdk/ios/index.d.ts` 中查阅。编写脚本时选目标平台对应的声明，例如 Android 的 `override.field` 可按类名指定静态字段，iOS 的同名方法接收实例和属性名。

## Frida 提供的 API

脚本可以直接使用 Frida 自带的 JavaScript API。例如，读取当前 App 的进程 ID：

```js
export default () => Process.id
```

运行 `meu help js`，或调用 MCP 工具 `help` 并传入 `{"topic":"js"}`，可获取本机 MEU 双端、Frida GumJS、Android Java 和 iOS ObjC 的声明文件绝对路径。
