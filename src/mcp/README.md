# MEU MCP

安装包后，在 MCP 宿主中配置 stdio 命令 `mobile-easy-use`。本地开发也可使用 `node /path/to/src/mcp/main.js`。
MCP 和 CLI 自动连接同一个本地后台。

| 工具 | 参数示例 | 成功结果 |
|---|---|---|
| `session.list` | `{}` | `{sessions: [...]}`。没有会话时返回 `{sessions: []}` |
| `session.connect` | `{"platform":"android","device":"emulator-5556","app":"com.example.app"}` | 后台会话信息，含 `sessionId` 和 `reused`。可按需启动后台 |
| `session.close` | `{"session":"<id>"}` | `{closed: true}`，会话不存在时为 `{closed: false}` |

首次连接后，从返回值取出 `sessionId`。后续工具的 `session` 参数接受这个 ID。

会话操作可省略 `session`，仅有一个就绪会话时自动选择。有多条会话记录时，`close` 必须指定 `session`。`connect` 接受 `progress` 和 `no-progress`，进度输出至 stderr。

## 页面观察与操作

这些工具均支持可选的 `session`。UI 查询结果位于 `structuredContent.result`。drive 操作成功时 `isError` 为 false，`structuredContent` 为空对象。
`inspect.ui.state` 查询元素状态，`inspect.ui.tree`、`inspect.ui.layout`、`inspect.ui.style`、`inspect.ui.screenshot` 分别读取子树、布局、可见程度和样式、截图。
`drive.click`、`drive.longPress`、`drive.input`、`drive.scroll`、`drive.wait` 提供 UI 操作。目标可以是 Android 的
`R.id.name`、iOS 的 accessibility identifier 或平台查询路径。点击、长按、输入和滚动也接受屏幕坐标。
设备操作失败时查看 `isError` 和 `structuredContent.code`。

以 Android ApiDemo 为例，依次调用：

| 工具 | arguments |
|---|---|
| `inspect.ui.tree` | `{"session":"<id>","target":"R.id.api_main_root","depth":5}` |
| `drive.click` | `{"session":"<id>","target":"R.id.api_menu_input"}` |
| `drive.wait` | `{"session":"<id>","target":"R.id.api_input_root","state":"visible","timeout-ms":8000}` |
| `inspect.ui.state` | `{"session":"<id>","state":"visible","target":"R.id.api_input_root"}` |

已知控件标识或路径时可直接传给 `target`。也可以用 `inspect.ui.tree` 查看控件层级、标识和文本。选中节点后，在同一会话中用它的 `meuId` 精确定位该控件。例如，向 `inspect.ui.layout`、`inspect.ui.style` 或 `drive.click` 传入 `{"target":"meuId::12"}`，即可查看该控件的布局、样式或点击它。

要比较多个节点的位置，可在树查询中传入 `"space":"target"`，一次获取所有节点相对于查询根节点的像素坐标和尺寸。

`session.connect` 返回连接信息时省略 `state` 和 `busy`。

## 观察任务

工具 `inspect.log` 在指定会话内按标签观察日志。源码示例见[日志观察](../../static-docs/zh/mcp/inspect.md#log)。

| 工具 | arguments 示例 | structuredContent |
|---|---|---|
| `inspect.log` | `{"session":"<id>","tag":["Checkout"]}` | `{watchId}` |
| `inspect.method` | `{"class":"Demo","method":"render","argument-types":["int"],"stack":2}`；iOS 使用 `selector` | `{watchId}` |
| `inspect.source` | `{"file":"/path/to/Demo.java","line":42,"stack":2}` | `{watchId}` |
| `inspect.current` | `{"session":"<id>","watchId":"<watchId>"}` | `{data, error?}`，包含启动以来的记录，可重复读取 |
| `inspect.stop` | `{"session":"<id>","watchId":"<watchId>"}` | 最终快照，成功停止后释放观察任务 |

CLI 和 MCP 可以在同一会话中交替读取或停止同一个 watch。SDK 报告采集失败时，MCP 标记 `isError` 并保留快照中已采集的记录。

## 管理已有修改

`override.list` 用于排查当前会话登记的覆盖，接收可选的 `session`，返回 `{overrides: [...]}`。
`override.remove` 使用安装时保存的 `overrideId`，成功返回 `{overrideId}`。CLI 和 MCP 共享这些记录。

MCP 的一级工具为 `session.connect / session.list / session.close / drive.click / drive.longPress / drive.input / drive.scroll / drive.wait / exec / inspect.ui.state / inspect.ui.tree / inspect.ui.layout / inspect.ui.style / inspect.ui.screenshot / inspect.log / inspect.method / inspect.source / inspect.current / inspect.stop / override.method / override.field / override.source / override.list / override.remove`。
双端的 `inspect.source` 和 `override.source` 使用同步 JS 条件模块，接收 `{ get }` 并返回布尔值。iOS 只能修改局部变量，参数只读。修改 Objective-C 对象前请确认变量为 strong 引用，否则可能导致 App 崩溃。

所有 `*-js` 字段均接受导出同步 default 函数的模块源码或 `./file.js[#export]` 文件引用。

`inspect.method` 支持 `filter-js / enter-js / leave-js`，`inspect.source` 支持 `condition-js / capture / capture-js`。
调用 `override.method`、`override.field`（Android 静态字段）或 `override.source` 安装覆盖，保存 `structuredContent.overrideId`，验证完成后在同一会话调用 `override.remove`。
`return / value / values / capture / argument-types` 直接传 JSON 值，所有 `*-js` 参数传 JavaScript 源码字符串。
`early-return` 和 `early-return-js` 仅支持 Android，前者接收 JSON 文本。
互斥参数通过 CLI 共用校验处理，例如 `return` 与 `return-js` 二选一。

## 代码入口

- `main.js` 读取启动参数，按行接收 stdio 请求并写回响应。
- `protocol.js` 处理 MCP 方法、校验工具入参并封装 JSON-RPC 响应。
- `tools/session.js` 定义会话工具，业务工具分别位于 `tools/drive.js`、`tools/override.js`、`tools/inspect.js`。每个工具的 schema 与后台调用放在一起。
- 这些工具通过仓库根目录的 `src/client/` 调用与 CLI 共享的后台。

## 执行脚本

`exec` 复用 CLI 和 server 的脚本执行能力，`script` 接收完整模块源码或文件引用。两者都支持相对静态导入 .js/.mjs；内联源码从 MCP 进程工作目录解析，文件模块从自身目录解析。
默认调用 default 导出，文件引用可以用 `#名称` 选择函数，`args` 直接传 JSON 值，作为导出函数的一个参数。
`session` 可选。相对文件路径与脚本中的相对基准文件路径均以 MCP 启动时的工作目录为基准。

```json
{"script":"export default function(args) { return { value: args.value + 1 }; }","args":{"value":41}}
```

```json
{"script":"/path/to/probe.js#run","session":"<id>","args":{"depth":3}}
```

成功结果位于 `structuredContent.result`，支持对象、数组、标量及 null。
沿用现有客户端等待期限。超时或断连后设备端操作可能继续执行，客户端不会重放已发送的请求。


## 共用命令层

`src/client/commands/` 接收结构化参数，负责动作校验和后台请求组装。
CLI 将位置参数、JSON 字符串和重复 flags 转换后调用它，MCP 直接传递 JSON 数据。
方法定义、源码位置、UI 目标校验由该目录内的小模块共用。
后台通信与启动仍位于 `src/client/request.js` 和 `src/client/lifecycle.js`。
CLI 的进度计时器留在 `src/cli/session/progress.js`，MCP 将收到的进度事件写到 stderr。
