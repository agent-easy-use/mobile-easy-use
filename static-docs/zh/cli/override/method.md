# meu override method

临时替换方法返回值。固定值和回调返回值均需匹配原方法的返回类型，例如 iOS 的 `BOOL` 使用 `0` 或 `1`。

## 示例

在 Android 上让 `getCount()` 临时返回 0，验证空购物车页面。请替换为你项目中的类名和方法名。

```sh
meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
```

返回示例

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

刷新购物车，检查是否显示空购物车页面。验证结束后，即使结果不符合预期，也要用实际返回的 ID 在同一会话中移除覆盖。

```sh
meu override remove ov-m5h2td00-a6k9rs-1
```

移除成功时返回 `{"ok":true}`。

### iOS 示例

iOS 使用带前缀的 Objective-C selector。验证后，按上面的步骤用本次返回的 ID 移除覆盖。

```sh
meu override method --class Cart --selector='- itemCount' --return 0
```

## 参数

表中的[回调模块](../exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--class` | 必填 | 目标类名。Android 使用完整 Java 类名，iOS 使用 Objective-C 类名。 |
| `--method` | Android 必填 | Java 方法名，与 iOS selector 二选一。 |
| `--argument-types` | 可选 | Android 参数类型数组，用于选定重载；空数组表示无参。 在 shell 中按 JSON 文本传入。 |
| `--selector` | iOS 必填 | Objective-C selector，含实例或类方法前缀，例如 `- refresh:`。 |
| `--return` | 二选一 | 固定返回值，和 return-js 互斥。 在 shell 中按 JSON 文本传入。 |
| `--return-js` | 二选一 | 回调模块。函数接收原方法实参，返回替换值。 |
| `--filter-js` | 可选 | 回调模块。函数按声明顺序接收实参（iOS 省略 self 和 _cmd）。返回 true 时替换，返回 false 时执行原方法。例如对 `- allowsCount:` 使用 `export default count => count > 10`。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `overrideId` | string | 安装成功时为新覆盖的 ID。 |
