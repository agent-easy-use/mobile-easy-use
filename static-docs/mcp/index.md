# MCP

让支持 MCP 的 Agent 通过标准输入输出调用 MEU。先完成[安装](../index.md#开始之前)，并确认 Agent 的运行环境可以找到 `mobile-easy-use` 命令。

- [配置客户端](./setup.md)
- [使用已有会话](./shared-session.md)

## 工具索引

| 工具 | 何时使用 | 成功时读取 |
| --- | --- | --- |
| [session.connect、session.list、session.close](./session.md) | 连接目标、查找已有会话、释放连接 | `sessionId`、`sessions` 或 `closed` |
| [drive.click 等五个工具](./drive.md) | 点击、输入、滚动、等待控件 | `result` |
| [inspect 系列工具](./inspect.md) | 读取 UI 或持续观察日志、方法、源码行 | UI 的 `result`、观察的 `watchId` 或快照 |
| [override.method 等五个工具](./override.md) | 安装、列举或移除临时覆盖 | `overrideId` 或 `overrides` |
| [exec](./exec.md) | 执行文件中的导出函数或一段源码 | `result` |
| [server](./server.md) | 查询、启动、停止或重启后台 | `running` 和 `port` |

表中字段均位于工具响应的 `structuredContent`。下文各工具页的 JSON 示例都是 `tools/call` 的 `arguments` 对象。例如，检查后台状态的完整请求参数如下：

```json
{"name":"server","arguments":{"action":"status"}}
```

除 `help` 外的工具都接受可选的整数 `port`（1–65535），默认使用 MCP 启动时选择的后台端口。工具参数不符合 schema 时会收到 JSON-RPC 错误 `-32602`；请求进入工具后，业务错误通常由 `isError: true` 和 `structuredContent` 返回。客户端可用 `tools/list` 读取当前版本的完整 schema。
