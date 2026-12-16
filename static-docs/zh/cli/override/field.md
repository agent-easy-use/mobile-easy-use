# meu override field

安装时写入 Android 静态字段一次，应用随后仍可修改。移除时会写回安装前保存的值，覆盖期间应用对该字段的更新也会被覆盖。

要设置 Android 实例字段或 iOS 可写的 Objective-C 实例属性，可用 `meu exec` 调用 SDK。见 [override.field 示例](../../sdk/override/field.md)。

## 示例

调用者保存安装响应中的 `result.overrideId`。下面用 `jq` 提取 ID，验证完成后在同一会话中移除这项覆盖。

```sh
override_id=$(meu override field --class com.example.CartSettings --field itemLimit --value 5 | jq -er '.result.overrideId')
# 执行读取该字段的操作，验证应用表现
meu override remove "$override_id"
```

## 参数

表中的[回调模块](../exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--class` | 必填 | 目标字段所属的完整 Java 类名。 |
| `--field` | 必填 | Android 静态字段名。 |
| `--value` | 二选一 | 字段的固定 JSON 值，和 value-js 互斥。 在 shell 中按 JSON 文本传入。 |
| `--value-js` | 二选一 | Android 回调模块。安装时调用一次无参函数，以返回值设置静态字段。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.overrideId` | string | 安装成功时为新覆盖的 ID。移除成功时返回同一个 ID。 |
