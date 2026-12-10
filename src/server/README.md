# MEU 会话基座

本目录实现入口无关的会话管理内核。CLI 和共享会话 MCP 通过 WebSocket 共享后台进程中的 `sessions/manager.js` 会话模块，而不是分别维护 App 连接。

**当前范围：**多会话、目标去重、建连复用、会话选择、执行互斥、失联通知与资源清理，以及可前台启动的 WebSocket 服务。包含真正的 Frida 连接适配。`src/cli/` 已接入 connect/close/exec，并在连接被拒绝时自动启动后台。`src/mcp/` 接入同一个后台，UI 工具通过 `execCommand` 调用 SDK。

## Review 路线

```text
src/server/
├── main.js                       前台进程入口、命令表组装与统一退出清理
├── exec/index.js                 读取脚本、生成模块名、依次调用 SDK loadModule 和 callModule
├── controller/                   宿主能力：处理 SDK controller.request
│   ├── index.js                  Host action 映射与分发
│   ├── files.js                  二进制产物落盘
│   ├── annotate-screenshot.js    截图标注并保存图片
│   └── compare-screenshot.js     基准路径解析、PNG/JPEG 像素对比
├── ios/                         iOS 连接准备与 Session 持有的资源
│   ├── loader/                  App runtime 加载入口、Shell 启动脚本与 LLDB Python 实现
│   └── runner/
│       ├── index.js              Runner 进程、Frida driver、输入调用与资源释放
│       ├── environment.js        模拟器端口、真机目标与签名配置
│       └── serve-runner.sh       构建/缓存并启动 XCTest Runner
├── transport/
│   ├── dispatch.js               通用请求校验、命令表查找、结果封装
│   └── websocket.js              WebSocket 监听、JSON 收发、消息大小限制
└── sessions/
    ├── manager.js                多会话索引、connect/list/run/close/shutdown
    ├── session.js                单会话状态、Frida/SDK、操作互斥与资源清理
    └── target.js                 目标与 endpoint 校验、错误码
```

1. 网络入口：`main.js` 组装命令表；`transport/websocket.js` 直接导入 `transport/dispatch.js`。两者共同构成通信层，不导入会话层或 Frida。
2. 会话主链：下面的内部接口 → `sessions/manager.js` 的 `connect()` → `sessions/session.js` 的状态转移、`run()` 与 `close()`。
3. 看 `sessions/session.js` 的 `open()`、`releaseResources()`：Frida 资源怎么获取与释放。
4. 对照 `test/mcp/server-sessions.test.js` 与 `test/mcp/server-websocket.test.js` 的生命周期和真实 WebSocket 测试。

没有继承链、命令注册框架、持久化会话数据库或自动操作重试。

### 启动与请求链路

`main.js` 直接导入会话模块，`startServer()` 用 Map 将模块方法映射为命令，通过 `listenWebSocket({ port, commands })` 启动监听。不创建或传递 SessionManager 实例。

manager 在一个后台进程中持有唯一的会话索引，只通过 `new Session(target)` 创建会话。Session 直接持有 device、fridaSession、sdkScript 和宿主资源；不再有 FridaConnection 中间对象。`session.js` 内部获取共享的 Frida DeviceManager，manager 不导入 Frida，也不持有或传递 DeviceManager。`shutdown()` 关闭所有会话后调用 session 模块的 `closeDeviceManager()`，即使会话清理失败也会尝试释放。重复 shutdown 共享同一次清理；关闭后不接受新工作，需要重新启动后台进程。

索引只有一个 Map：`targetKey → { target, promise, session }`。同目标 connect 共享初始化 Promise；初始化成功后保存 session。按 sessionId 查询及 endpoint 冲突检查直接遍历记录，不维护第二个索引。正常初始化期间 session 为空；初始化失败进入清理时也会保存失效 session，便于展示 closing 状态、清理错误，并通过 sessionId 重试 close。

每条请求沿以下链路执行；`main()` 不参与逐条请求处理：

```text
WebSocket 收到消息 → JSON.parse → handleRequest(request, commands)
  → 校验请求 → commands.get(method) → await handler(params)
  → 具体命令调用 sessions.connect/close/listSessions，exec 通过 sessions.run 执行
  → 返回 {id, ok, result, error} → WebSocket 发送 JSON
```

通信层只校验 `id/method/params` 的通用格式，查找命令并统一包装响应，不包含具体命令名或业务分支。命令表直接引用模块方法；参数解析和校验在方法内完成，例如 `sessions.close({ sessionId })` 自行校验 sessionId。新增命令只需添加处理函数和映射，不修改通信层。

`websocket.js` 负责非法 JSON、消息大小和通信侧异常，直接调用 `dispatch.js` 的 `handleRequest(request, commands)`；后者将命令执行异常转换为协议响应。客户端断开不销毁会话。

## WebSocket 启动与协议

```bash
npm run start:server
# 等价于 node src/server/main.js，默认 ws://127.0.0.1:48484
npm run start:server -- --port 48485
```

启动后日志写 stderr。监听地址固定为 `127.0.0.1`，只能配置端口（1～65535），端口占用直接失败，不自动换端口。手动启动时前台运行；CLI 自动启动或 meu server start 时由 src/client/lifecycle.js 创建独立后台进程并将日志写入临时文件。服务不自动退出空闲进程；SIGINT/SIGTERM/SIGHUP 触发统一关闭。meu server stop/restart 通过 server.stop 管理后台，meu server status 和 meu session list 只查询，不自动启动。

### 清理日志

日志统一包含 ISO 时间、server 或 sessionId，不引入日志框架。需要在关闭终端后查看时，启动时将 stderr 追加到文件：

```bash
node src/server/main.js 2>> /tmp/meu-server.log
# 在另一个终端查看
tail -f /tmp/meu-server.log
```

正常关闭有会话的后台时，可看到以下事件（省略时间和具体 sessionId）：

```text
[server] shutdown started reason=SIGINT
[server] stopped accepting requests; listener retained until cleanup finishes
[server] session cleanup started count=1
[session:...] closing force=true
[session:...] SDK Script: released
[session:...] Frida session: released
[session:...] remote device: released
[session:...] closed
[server] DeviceManager closed
[server] WebSocket closed
[server] shutdown completed
```

资源释放成功后才打印 released；未获取或已经释放的资源打印 skipped。每项失败带资源名称、sessionId 和错误原因，继续尝试其他资源；全部成功才打印 shutdown completed。失败打印 shutdown failed，超过 15 秒打印 shutdown timed out 并强制退出。初始化、失联和普通 close 同样记录对应会话日志。

SIGKILL、进程崩溃或机器断电无法保证清理和日志输出。日志只能确认宿主释放调用完成，不能证明 App 内所有副作用都已撤销。

不使用 token，不做客户端身份或 Origin 校验。只适用于可信本机开发环境；本机其他进程以及能连接该地址的浏览器网页也可能访问或关闭共享会话。监听地址与 `session.connect` 中的 Frida endpoint 是两回事。

每条 WebSocket 文本消息包含一个 JSON 请求，不使用 JSON-RPC，也不额外提供 HTTP API：

```json
{"id":"1","method":"session.list","params":{}}
```

```json
{"id":"1","ok":true,"result":[],"error":null}
```

connect 请求可在顶层指定 `progress: true`。后台通过同一 WebSocket 发送中间消息，最终响应格式保持不变：

```json
{"id":"2","type":"progress","progress":{"stage":"app","message":"SDK 已就绪","done":true}}
```

`stage` 区分 app、runner、connect，`done` 表示该阶段结束，不表示整个请求成功。通信层将发送函数作为命令的第二个参数传入；未启用时不发送进度。没有历史缓存、订阅或心跳。

| method | params | result |
| --- | --- | --- |
| `server.info` | `{}` | `name`、包版本 `version`、`protocolVersion: 1` |
| `server.stop` | `{}` | 直接执行 shutdown，关闭请求连接，不保证返回普通响应；CLI 另行确认端口停止监听 |
| `session.connect` | `platform/deviceId/appId/endpoint` | 会话信息和 `reused` |
| `session.list` | `{}` | 当前会话信息数组 |
| `session.close` | `{ "sessionId": "..." }` 或 `{}` | 省略 ID 时只关闭唯一会话，否则报 SESSION_REQUIRED；成功返回 `true`，指定 ID 不存在返回 `false` |
| `exec` | `{ filePath 或 source, method?, args?, sessionId? }` | callModule 经 Frida RPC 传回的结果，由 WebSocket 输出 JSON |

例如连接预先准备好的 Android endpoint：

```json
{"id":"2","method":"session.connect","params":{"platform":"android","deviceId":"emulator-5556","appId":"com.agenteasyuse.mobileeasyuse.apidemo","endpoint":{"host":"127.0.0.1","port":28484}}}
```

- `id` 为非空字符串；客户端保证同一连接中未完成的 ID 不重复。服务不维护请求注册表，不做去重或重放。
- `params` 省略时为 `{}`，显式 `null`、数组或其他类型非法。
- 失败统一返回 `{"id":"...","ok":false,"result":null,"error":{"code":"...","message":"..."}}`，不返回 stack。JSON 无法解析或 id 非法时使用 `id: null`。
- 未知操作返回 `METHOD_NOT_FOUND`。内部 `run()`、SDK 调用和 exec 尚未暴露给网络。
- 请求独立执行，响应可以乱序，通过 id 匹配；会话互斥由会话层管理。没有通信层队列、执行超时或自动重试。
- 客户端断开不关闭会话、不取消已接受的请求。连接关闭后不再发送或缓存结果；重连后可以查询会话，但不能假定上一次请求没有执行。
- 收发消息上限 16 MiB。过大响应返回 `RESPONSE_TOO_LARGE`；收到二进制消息关闭该连接（1003），收到超限消息由 WebSocket 库关闭连接（1009）。
- server.stop 和进程信号共用 shutdown → stop，包括 15 秒期限、错误日志与退出码。命令直接调用 shutdown；通信层保持普通的请求分发，不提供关闭回调机制。CLI 的 stop 方法负责处理预期断连并检查端口。
- 退出先拒绝新请求（返回 SERVER_STOPPING），保留监听端口，然后 shutdown 会话（包括释放共享 DeviceManager），最后关闭监听并终止客户端连接。清理失败仍尝试其他步骤，进程非零退出；错误记录在日志中，不依赖原请求返回。主动停止服务可能使其他未返回的请求失去响应，不保证取消操作或回滚效果。

## 内部接口

```js
import * as sessions from './src/server/sessions/manager.js';

try {
  const session = await sessions.connect({
    platform: 'android',
    deviceId: 'emulator-5556',
    appId: 'com.example.app',
    endpoint: { host: '127.0.0.1', port: 28484 },
  });
  const status = await sessions.run(session.sessionId,
    session => session.sdkScript.exports.runtimeStatus());
  console.log(status, sessions.listSessions());
  await sessions.close({ sessionId: session.sessionId });
} finally {
  await sessions.shutdown();
}
```

`run(sessionId, operation)` 是后台内部接口，operation 接收 Session 本身，可通过 `session.sdkScript` 调用 SDK。operation 是宿主函数，不是网络上传来的函数；exec 处理器通过它取得互斥执行权，后续 SDK 路由也可复用。网络客户端只会提交结构化请求，不能直接访问 Session 对象。

### exec 执行链路

文件入口使用磁盘绝对路径，内联入口使用请求 cwd 下的虚拟文件名。server 解析相对静态导入和转导出，通过 SDK 过滤已加载的绝对路径，递归准备缺失的依赖。依赖在同一 SDK 会话中复用，每次入口加载时追加 server 全局递增的执行编号。通过 `loadModule({ path, source })` 加载入口后，`callModule({ path, method, args })` 调用指定导出函数（默认 `main`）。可选的 `args` 字段承载一个 JSON 值，结果通过 Frida RPC 返回。

每次执行生成新模块名，同一文件可以修改后再次执行。模块与 hook 随会话保留，执行结束不卸载 SDK。详细参数及序列化规则见 [CLI 说明](../cli/README.md)。

### 身份与选择

- `platform + deviceId + appId` 是目标身份。调用方提供确定、规范化的设备 ID，不接受带首尾空白的别名；本层不探测设备。
- endpoint 是预先准备好的 Frida IP/端口，默认 host 为 `127.0.0.1`。不做域名解析，也不管理 ADB、iproxy 或外部转发。
- ready 会话重复 connect 直接返回相同 sessionId，不检查 busy，不做健康探测；不同客户端连接的概念不进入会话内核。ready 表示后台当前状态，不承诺目标在返回瞬间一定在线。
- 同目标建连中，请求等待同一次初始化；不同目标可同时初始化。目标和 endpoint 在初始化前就被占用。
- 同目标改 endpoint 报 `TARGET_CONFLICT`；不同目标使用相同 endpoint 报 `ENDPOINT_IN_USE`。
- 指定 ID 精确寻址；不指定时只有一个 ready 会话才自动选择。忙碌的 ready 会话仍计入数量。
- sessionId 是一次执行环境的身份。关闭或失联清理完成后重新 connect 会生成新 ID，旧 ID 不跳转到新环境。connect 不自动清理或递归重建已有记录。
- list 同步返回，不等待初始化 Promise。列表包含 connecting/ready/closing，不包含已成功关闭的记录；connecting 由 session 为空推导，只展示目标信息，不暴露 sessionId。closing 的 sessionId 和清理错误可被查询。

### 状态、并发与清理

```text
初始化 Promise → 保存 ready Session → closing → closed（移除记录）
       └─ 初始化失败 → 保存失效 Session → 清理
```

- 同 session 的顶层调用互斥，不排队。调用异常释放锁，但不自动销毁会话。
- connect 不占用操作锁。已有 closing 会话明确返回 `SESSION_CLOSING`，不等待清理、不自动重试。
- 宿主回调属于当前操作，不重新进入 `run()`，避免自己等待自己。已安装 hook 的设备侧回调不受顶层操作锁串行化。
- 客户端断开不释放会话、不取消操作。只有显式 close、环境失联或后台 shutdown 才释放资源。
- close 按 sessionId 查找已保存的 Session，不等待其他目标初始化。省略 ID 时仅在恰好一条记录时自动选择（计入初始化和关闭中的记录）；唯一记录尚在初始化时报 SESSION_CONNECTING。正在执行时仍拒绝普通 close。关闭请求并发到达时合并同一次清理。
- 失联立即使会话不可执行，并使正在等待的调用收到 `SESSION_DISCONNECTED`，不等待原操作自行返回、不重放操作。
- 初始化期间失联，先等初始化停止获取资源，再清理，避免清理后继续产生新资源。
- 成功清理后才释放 target 和 endpoint 占位。清理失败保留 closing 记录，通过 list 获取 sessionId 后显式 close 重试；connect 不再代为重试清理。
- shutdown 禁止新工作、等待初始化收尾，并强制关闭所有会话。会话内核不设置运行超时；`main.js` 负责进程的最终退出期限。
- 首次初始化仍验证 Frida 存活与 runtime 的 available/platform/appId，不包含发布版本兼容策略；移除的只是复用会话时的重复健康检查。

## 平台资源边界

已接入 iOS runtime loader、XCTest Runner 与 ios.input.perform，以及 file.write、screenshot.annotate、screenshot.compare。Session.open 并行启动 App 和 Runner：App 分支通过 LLDB 加载 runtime 并 detach，再连接 Frida、加载 SDK 并校验身份；Runner 分支启动 XCTest 并加载 Driver。两边完成后才绑定 App、返回 connect 成功。任一分支失败时，等待两条启动链都结束，再由会话原有清理流程释放资源。Runner 失联使所属 Session 失效并清理。用于断点调试的 LLDB action 尚未接入。

loader 的 Shell/Python 实现沿用原 MCP 加载流程，独立放在 server 下，不依赖 src。加载任务结束即释放 LLDB，App 原生库保留到 App 进程退出；Session.close 不执行 dlclose。已加载的 runtime 可复用。加载失败直接使 connect 失败，不继续连接 Frida。

Runner 作为 iOS 专属宿主能力位于 ios/runner/。serve-runner.sh 沿用已有构建和签名缓存逻辑；Runner 从 App endpoint 推导地址，host 相同、端口 + 1。模拟器使用该端口启动，真机由调用方将该端口转发到设备 8485，不创建 iproxy。Runner 按 src/server/ios/runner/version 文件记录的独立版本从 MEU_HOME/ios/<version>/runner 加载，该版本与 npm 包版本、App runtime releaseVersion 独立维护，不扫描最新版本，真机使用既有 ios/signing/devices 配置。每台设备只允许一个绑定 App 的 Runner；重复 connect 复用 Session，不重复创建 Runner。

当前不保留未使用的 prepareHost、handleMessage、onError 构造注入接口。后续平台能力直接接入 Session 的初始化和消息处理流程，不引入资源插件注册系统。

- `session.own(resource)`：登记需要随会话关闭的宿主资源，resource 提供异步 `close()`。先登记资源再异步启动，确保部分初始化失败也能清理。
- `session.handleMessage(message, data)`：异步处理 SDK 消息，将独立的二进制 data 一并传给 controller/index.js 的 action Map，不获取会话操作锁；结果或错误按 requestId 回复 SDK。
- 消息处理和被动断连清理错误写 stderr；清理错误同时保留在会话列表中。

Session 只保留一套 state；closePromise 仅用于合并并发关闭，不是另一份关闭状态。`close()` 管理互斥、状态和失败重试，`releaseResources()` 逐项释放资源。初始化的 runtime 校验直接放在 openApp 内，不再保留独立 check 方法及状态缓存。

资源按登记的逆序关闭，然后卸载 SDK、detach、移除本进程的 remote device。LLDB 等应晚于 Runner 登记，以便优先恢复/分离调试进程。每步都尝试清理；只保留未成功释放的资源供后续重试。单个会话不关闭 DeviceManager；会话模块统一在 shutdown 时关闭，main 不再管理它。

Android 的 App/Gadget 必须已经可达。iOS connect 自动加载 App runtime 并准备 XCTest Runner（首次可能需要构建）。Runner 在 App SDK 卸载之前释放，包括 driver Script、Frida Session、remote device 和自身进程组。平台接入不在基座里创建 ADB/iproxy 转发。

### 文件与截图

每个 Session 的产物目录为系统临时目录下的 meu/<sessionId>，首次写入时创建。file.write 的相对路径基于该目录，绝对路径也必须在目录内；保留二进制原始内容。截图保存在 screenshots 子目录，返回绝对 filePath 及图片元信息。close/shutdown 不删除产物。

标注和对比算法沿用原 MCP 实现，源码独立放在 controller/。支持 PNG/JPEG：有标注的图片输出 PNG；无标注保留原始图片。对比支持 maxDiffPixelRatio，尺寸不同返回 matches:false。

CLI 对文件脚本和 --code 都传递当前工作目录 cwd。exec 在 RPC 执行期间保存 activeCwd，并在 finally 中清空。相对 baselinePath 统一基于该目录解析，与脚本文件位置及后台启动目录无关；绝对路径直接使用。Host 操作异常通过 Controller 响应返回，不影响后续 exec。

## 验证

```bash
node --experimental-vm-modules --test test/mcp/server-sessions.test.js
node --experimental-vm-modules --test test/mcp/server-websocket.test.js test/mcp/cli.test.js
```

这些是 Host 会话生命周期测试，不 mock 原生业务行为，也不证明 SDK、Runner 或 LLDB 功能正确。

测试通过 VM 模块隔离会话状态和替换底层连接，避免用例互相影响；生产模块不提供测试专用的 reset 或依赖注入接口。

准备好设备/App、SDK bundle 和外部转发后，可用真实 Frida 验证：

```bash
npm run build
node test/e2e/server-session-smoke.mjs --platform android --device emulator-5556 \
  --app com.agenteasyuse.mobileeasyuse.apidemo --port 28484
node test/e2e/server-exec-smoke.mjs --platform android --device emulator-5556 \
  --app com.agenteasyuse.mobileeasyuse.apidemo --port 28484
```

该会话冒烟测试验证 SDK Script 状态复用、同目标去重、目标不匹配后的清理、关闭后环境重建、SDK 卸载后的失联处理。不安装 App，不创建或删除外部转发；iOS connect 会通过 loader 启动或复用 App、加载 runtime 并释放 LLDB，随后启动 Runner。

启动 iOS 模拟器并安装含 MEU 原生库的 ApiDemo 后，验证自动加载 runtime、真实 Runner 点击、页面变化、会话复用、关闭和重连：

```bash
node test/e2e/server-ios-runner-smoke.mjs --device <simulator-udid>
```

### 本轮验证记录（2026-11-26）

- SDK JS 三个平台构建任务通过；Host 测试共 145 项通过，其中会话基座新增 18 项、WebSocket 新增 10 项。
- Android 实际 WebSocket 链路通过：默认端口 48484，connect 后客户端断开，另一客户端复用同一会话，list/close 正常；后台和测试临时转发均已清理。
- Android `emulator-5556`、ApiDemo runtime `0.2.0`：上述六项真实 Frida 冒烟检查通过。安装使用现有预构建 APK，没有重建原生库或 App；测试准备在基座外创建临时 ADB 转发，结束后删除。
- iOS 模拟器：外部准备调用现有 loader 时，LLDB 报 `could not stop process for dyld state query: Halt timed out`，未进入会话冒烟测试。不能据此宣称 iOS 会话或 Runner/LLDB 能力已通过验证。
