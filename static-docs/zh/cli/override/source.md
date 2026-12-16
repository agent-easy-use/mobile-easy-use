# meu override source

在指定源码行改写变量或提前返回。

## 示例

调用者保存安装响应中的 `result.overrideId`。下面用 `jq` 提取 ID，验证完成后在同一会话中移除这项覆盖。

```sh
override_id=$(meu override source --file ./Cart.java --line 42 --values '{"count":0}' | jq -er '.result.overrideId')
# 触发目标源码行，验证覆盖效果
meu override remove "$override_id"
```

Android 上可在命中该行时提前返回：

```sh
meu override source --file ./Cart.java --line 42 --early-return-js 'export default () => undefined'
```

iOS 在当前栈帧求值。例如，只有 `count > 0` 时才提前返回：

```sh
meu override source --file ./Cart.m --line 42 --early-return 'price + 1' --condition 'count > 0'
```

## 参数

表中的[回调模块](../exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `--line` | 必填 | 源码行号，从 1 开始。 |
| `--values` | 条件必填 | 变量名到替换值的映射；写入变量与提前返回至少选一项。 在 shell 中按 JSON 文本传入。 |
| `--value-js` | 可选 | Android 回调模块。安装时调用一次无参函数取得变量映射，与 `values` 互斥。 |
| `--early-return` | 条件必填 | 提前返回值：Android 接收 JSON 文本，iOS 接收原生表达式。 |
| `--early-return-js` | 可选 | Android 回调模块。命中并写入变量后调用函数，可用 `get` 读取局部值并计算提前返回值。与 `early-return` 互斥。 |
| `--condition` | 可选 | Android 传回调模块，例如 `export default ({ get }) => get("count") > 0`。iOS 传 LLDB 表达式，例如 `count > 0`。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.overrideId` | string | 安装成功时为新覆盖的 ID。移除成功时返回同一个 ID。 |

`early-return` 两端均接收文本。Android 按 JSON 文本解析，iOS 在当前栈帧求原生表达式的值。条件在 Android 上使用同步 JS 谓词，在 iOS 上使用原生表达式。
