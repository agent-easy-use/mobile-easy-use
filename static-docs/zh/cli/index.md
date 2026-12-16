# CLI

安装后运行 `meu --help` 查看命令。第一次使用时，先[连接应用](./session/connect.md)，再用 [drive](./drive/) 操作界面、用 [inspect](./inspect/) 检查结果。

| 命令 | 用途 |
| --- | --- |
| [session](./session/) | 连接应用，列出或关闭会话 |
| [drive](./drive/) | 点击、输入、滚动和等待 |
| [inspect](./inspect/) | 检查页面状态、读取观察记录 |
| [override](./override/) | 管理当前会话中的临时覆盖 |
| [exec](./exec.md) | 执行 JavaScript 文件或内联源码 |
| [test](../test/run.md) | 连接应用、运行测试文件并关闭会话 |

test 输出一行测试汇总。其他业务命令将 JSON 写入 stdout。先看 `ok`，再读取 `result` 或 `error`。有多个会话时，在应用操作命令中传入 `--session <sessionId>`。
