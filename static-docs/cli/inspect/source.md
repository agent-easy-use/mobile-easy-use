# meu inspect source

观察源码行命中及局部值。

## 示例

调用者保存启动响应中的 `result.watchId`。下面用 `jq` 提取 ID，后续命令使用同一会话。

```sh
watch_id=$(meu inspect source --file ./Cart.java --line 42 --capture '{"quantity":"count"}' | jq -er '.result.watchId')
# 在应用中执行经过目标源码行的操作
meu inspect current "$watch_id"
meu inspect stop "$watch_id"
```

需要中途查看时可多次调用 `current`，每次都返回从开始观察至今的累计记录。采集结束时调用 `stop`，它返回最后一次快照并释放该 ID。

## 参数

表中的[回调模块](../exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `--line` | 必填 | 源码行号，从 1 开始。 |
| `--condition` | 可选 | Android 传回调模块，例如 `export default ({ get }) => get("count") > 0`。iOS 传 LLDB 表达式，例如 `count > 0`。 |
| `--stack` | 可选 | 采集调用栈的深度，非负整数，默认 0。 |
| `--capture` | 二选一，可省略 | 对象，键为输出字段名，值为 Android 局部变量名或 iOS 表达式。 在 shell 中按 JSON 文本传入。 |
| `--capture-js` | 二选一，可省略 | Android 回调模块。安装时调用无参函数取得采集映射，每项填局部变量名或命中时执行的同步函数。与 `capture` 互斥。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.watchId` | string | 启动观察时返回的 ID，仅在创建它的会话内有效。 |

`current` 和 `stop` 返回相同结构的快照。

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.ok` | boolean | 本次采集是否成功。 |
| `result.data` | array | 累计记录，采集失败时也可能包含部分数据。 |
| `result.error` | string / null | 采集失败的原因，成功时为 null。 |

## iOS 构建的调试符号

本机 Xcode 构建通常由 LLDB 自动发现符号。如果使用 CI 生成的 dSYM，可在目标工程的 `.meu/config.json` 指定与已安装构建 UUID 匹配的 dSYM 包或 DWARF 文件。此配置也用于 `override.source`。

```json
{
  "ios": {
    "debugger": {
      "dsymPaths": ["./symbols/App.app.dSYM"]
    }
  }
}
```

相对路径从配置文件所在目录解析，所以上例指向工程内的 `.meu/symbols/App.app.dSYM`。省略或留空数组时，使用 LLDB 默认的符号发现机制。
