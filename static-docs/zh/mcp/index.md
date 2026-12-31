# MCP

让支持 MCP 的 Agent 通过标准输入输出调用 MEU。先完成[安装](../index.md#quick-start)，并确认 Agent 的运行环境可以找到 `mobile-easy-use` 命令。

- [配置客户端](./setup.md)
- [使用已有会话](./shared-session.md)

在运行 MEU 的电脑上，用 CLI 按需查看帮助。设备准备使用 `meu help device`，控件定位使用 `meu help target`，脚本和类型声明使用 `meu help js`。

## 工具索引

| 工具 | 何时使用 | 成功时读取 |
| --- | --- | --- |
| [session.connect、session.list、session.close](./session.md) | 连接目标、查找已有会话、释放连接 | `sessionId`、`sessions` 或 `closed` |
| [drive.click 等五个工具](./drive.md) | 点击、输入、滚动、等待控件 | `isError: false`，`structuredContent: {}` |
| [inspect 系列工具](./inspect.md) | 读取 UI 或持续观察日志、方法、源码行 | UI 的 `result`、观察的 `watchId` 或快照 |
| [override.method 等五个工具](./override.md) | 安装、列举或移除临时覆盖 | `overrideId` 或 `overrides` |
| [exec](./exec.md) | 执行文件中的导出函数或一段源码 | `result` |

从 `structuredContent` 读取返回数据。除标明为返回值的示例外，各工具页的 JSON 示例均为 `tools/call` 的 `arguments` 对象。例如，列出已有会话的完整请求参数如下：

```json
{"name":"session.list","arguments":{}}
```

工具参数不符合 schema 时会收到 JSON-RPC 错误 `-32602`；请求进入工具后，业务错误通常由 `isError: true` 和 `structuredContent` 返回。客户端可用 `tools/list` 读取当前版本的完整 schema。
