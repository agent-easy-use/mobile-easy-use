# CLI

安装后运行 `meu --help` 查看命令。第一次使用时，先[连接应用](./session/connect.md)，再用 [drive](./drive/) 操作界面、用 [inspect](./inspect/) 检查结果。

| 命令 | 用途 |
| --- | --- |
| [help device](../intro/device.md) | 查看模拟器、USB 和无线调试准备步骤 |
| [session](./session/) | 连接应用，列出或关闭会话 |
| [drive](./drive/) | 点击、输入、滚动和等待 |
| [inspect](./inspect/) | 检查页面状态、读取观察记录 |
| [override](./override/) | 管理当前会话中的临时覆盖 |
| [exec](./exec.md) | 执行 JavaScript 文件或内联源码 |
| [test](../test/run.md) | 连接应用、运行测试文件并关闭会话 |

有多个会话时，用 `--session <sessionId>` 指定目标会话。

CLI 和 MCP 共用一个本地后台。`meu server status` 只查询状态。`meu server start` 会启动后台或复用协议兼容的后台。

如果收到 `INCOMPATIBLE_SERVER`，请先确认其他客户端的操作可以中断，再运行 `meu server restart`。手动重启和 `meu server stop` 都会关闭所有会话。

## 读取命令输出

`meu test` 输出一行测试汇总。其他业务命令向 stdout 写入一个 JSON 对象。先检查退出码，成功为 0，失败为 1。

- `drive click` 和 `override remove` 成功时返回 `{"ok":true}`。
- `inspect ui visible` 返回 `{"visible":true}` 或 `{"visible":false}`。两者都表示查询成功。
- `session list` 和 `override list` 分别返回 `sessions` 和 `overrides` 数组。
- `exec` 将脚本返回值放在 `result` 中，脚本可以安全地返回名为 `error` 的字段。

命令失败时读取 `error.code` 和 `error.message`。例如，未知命令返回 `{"error":{"code":"INVALID_ARGUMENT","message":"Unknown command: --verion"}}`。

从 CLI 1.1.0 迁移时，请将脚本中的 `.result.watchId` 等路径改为 `.watchId`，并用退出码判断命令是否成功。
