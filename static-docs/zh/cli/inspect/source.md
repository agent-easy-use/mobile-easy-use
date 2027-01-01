# meu inspect source

选择变量初始化之后的可执行行。每次命中都会记录时间和线程，按需采集局部变量和调用栈。

## 示例

假设刷新购物车时，`Cart.swift` 第 42 行会用到局部变量 `price`。请替换为你项目中的文件、行号和变量名。

```sh
meu inspect source --file ./Cart.swift --line 42 --capture '{"price":"price"}'
```

命令返回一个 `watchId`。下面的 ID 仅为示例。

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

在 App 中刷新购物车，再用实际返回的 ID 停止观察并读取结果。

```sh
meu inspect stop watch-m5h2td00-a6k9rs-1
```

以下节选显示，第一次命中时 `data[0].capture.price` 为 `59`。

```json
{"data":[{"capture":{"price":59}}]}
```

要继续观察，可以在停止前运行 `meu inspect current <watchId>`，查看累计记录。

## 参数

表中的[回调模块](../exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `--line` | 必填 | 源码行号，从 1 开始。 |
| `--condition-js` | 可选 | 同步返回布尔值，例如 `export default ({ get }) => get("price") > 0`。 |
| `--stack` | 可选 | 采集调用栈的深度，非负整数，默认 0，iOS 最多 256 层。 |
| `--capture` | 二选一，可省略 | 对象，键为输出字段名，值为局部变量名。在 shell 中按 JSON 文本传入。 |
| `--capture-js` | 二选一，可省略 | 回调模块。安装时调用无参函数取得采集映射，每项填局部变量名或命中时执行的同步函数。与 `capture` 互斥。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `watchId` | string | 启动观察时返回的 ID，仅在创建它的会话内有效。 |

`current` 和 `stop` 返回相同结构的快照。

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `data` | array | 累计记录，采集失败时也可能包含部分数据。 |
| `error` | object | 采集失败时，`code` 为 `CAPTURE_FAILED`，`message` 说明原因。命令保留已采集的 `data`，退出码为 1。 |
| `location.status` | string | `bound` 表示观察已就绪。Android 上的 `waiting` 表示还在等待绑定。 |
| `location.method` | string 或 null | 观察点对应的方法（如可用）。 |
