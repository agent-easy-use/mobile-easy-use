# meu override field

安装时写入 Android 静态字段一次，应用随后仍可修改。移除时会写回安装前保存的值，覆盖期间应用对该字段的更新也会被覆盖。

要设置 Android 实例字段或 iOS 可写的 Objective-C 实例属性，可用 `meu exec` 调用 SDK。见 [override.field 示例](../../sdk/override/field.md)。

## 示例

将 Android 购物车数量上限临时改为 5。请替换为你项目中的类名和字段名。

```sh
meu override field --class com.example.CartSettings --field itemLimit --value 5
```

返回示例

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

尝试添加第六件商品。验证结束后，即使结果不符合预期，也要用实际返回的 ID 在同一会话中移除覆盖。

```sh
meu override remove ov-m5h2td00-a6k9rs-1
```

移除成功时返回 `{"ok":true}`。

## 参数

表中的[回调模块](../exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--class` | 必填 | 目标字段所属的完整 Java 类名。 |
| `--field` | 必填 | Android 静态字段名。 |
| `--value` | 二选一 | 字段的固定 JSON 值，和 value-js 互斥。 在 shell 中按 JSON 文本传入。 |
| `--value-js` | 二选一 | Android 回调模块。安装时调用一次无参函数，以返回值设置静态字段。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `overrideId` | string | 安装成功时为新覆盖的 ID。 |
