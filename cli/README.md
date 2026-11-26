# MEU CLI

先启动后台，再调用 CLI。开发时无需安装命令：

```bash
npm run start:server
node cli/main.js connect --platform android --device emulator-5556 --app com.example.app --endpoint 127.0.0.1:28484
node cli/main.js close --session <sessionId>
```

安装 npm 包后使用 `meu` 代替 `node cli/main.js`。`--help` 查看用法。
`--port` 指定后台端口（默认 48484），`--endpoint` 指向事先准备好的 App Frida 地址；CLI 不管理转发。

## 设计与架构

CLI 是后台服务的薄客户端，只负责命令行参数转换、请求发送和结果输出。不依赖 `server/` 或 `src/` 模块，不直接调用 Frida，也不持有 App 会话。

### 模块职责

```text
cli/
├── main.js           命令入口、参数解析、help、输出和退出码
├── client.js         WebSocket 单次请求与连接清理
├── connect/index.js  connect 参数定义与请求参数映射
└── close/index.js    close 参数定义与请求参数映射
```

`main.js` 使用 Map 选择命令。命令模块提供 `options`、`help` 和 `params(values)`；公共的后台端口参数与输出逻辑由入口处理。当前入口将命令名映射为 `session.connect` 或 `session.close`，不引入命令注册框架或连接池。

### 通信机制

```text
CLI → WebSocket → server/transport → server/dispatch → SessionManager → Frida/App
CLI ← WebSocket ← {id, ok, result, error}
```

每次调用连接 `ws://127.0.0.1:<port>`，发送一条请求，等待对应响应：

```js
{ id, method: 'session.connect', params: { platform, deviceId, appId, endpoint } }
{ id, method: 'session.close', params: { sessionId } }
```

`id` 由客户端生成，用于匹配响应。`connect` 连接目标或复用已有会话；`close` 必须指定 sessionId。后台响应格式为 `{id, ok, result, error}`。

### 生命周期与错误处理

CLI 的 WebSocket 是短连接，后台持有的 App 会话独立于客户端连接。CLI 退出不会关闭 App 会话；显式 close、环境失联或后台退出时由后台清理。

收到响应或发生错误后，客户端清除定时器、断开 WebSocket。入口输出结果并设置 `process.exitCode`，待剩余 I/O 处理完成后 Node 自然退出，不调用 `process.exit()` 强制结束。

stdout 输出一条 JSON；help 除外。成功退出码 0，失败为 1。后台响应原样输出，本地错误也采用相同结构，发送请求前的参数错误 id 为 null。
请求等待上限 30 秒，不重试、不自动启动后台。超时或连接中断不代表后台取消操作；可重复 connect 查询/复用目标会话。
