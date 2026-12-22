# MEU CLI

业务命令会自动启动后台。开发时无需安装命令：

```bash
node src/cli/main.js server status
node src/cli/main.js session connect --platform android --device emulator-5556 --app com.example.app
node src/cli/main.js session close --session <sessionId>
node src/cli/main.js session close
node src/cli/main.js exec ./probe.js --args '{"id":"123"}'
node src/cli/main.js session list
```

通过 package.json 的 bin 暴露 meu，入口保留 Node shebang 和可执行权限。安装 npm 包后使用 `meu` 代替 `node src/cli/main.js`；本地可先 npm run build，再 npm link。`--help` 查看用法。
CLI 和 MCP 共用本地后台。指定平台只有一台可用设备时可省略 `--device`。

## integrate

使用 `--check` 检查产物中是否包含 MEU 文件。该选项单独使用，只检查文件路径，无需 SDK、签名或本地集成产物，不生成文件。

```bash
meu integrate app.apk --check
meu integrate MyApp.app --check
```

Android 按每个含原生库的 ABI 检查，iOS 只检查主应用。文件齐全时返回 `{"integrated":true}`，全部缺失时返回 `{"integrated":false}`。仅存在部分文件时报 `INCOMPLETE_INTEGRATION`，正常集成也会停止。检查结果不代表签名或运行时可用，安装后可通过 `meu session connect` 和 `runtimeStatus()` 验证。

`meu integrate` 在本地处理自己的开发包，无需后台或设备。默认在输入旁输出 `app-meu.apk` 或 `MyApp-meu.app`，成功后自动覆盖同名输出文件，失败时保留上次产物。输出路径不能指向原始输入包。CLI 根据 npm 包内的兼容表选择最新兼容 Release，自动下载缺失产物并校验 SHA256。缓存位于 `MEU_HOME`（默认 `~/.meu`），完整时可离线使用。下载进度写入 stderr，stdout 仅输出 JSON。首次解压需要系统提供 `tar`。

源码集成时可单独准备产物，无需传入安装包或签名参数。两端均返回 `releaseVersion`，Android 另返回 `repositoryPath`，iOS 另返回 `integrationPath` 和 `runnerPath`。

```bash
meu integrate --prepare android
meu integrate --prepare ios
```

直接集成安装包时运行以下命令之一。

```bash
meu integrate app.apk
meu integrate app.apk --signing-config ./keystore.properties
meu integrate MyApp.app
meu integrate MyApp.app --identity "<certificate SHA-1>" --profile dev.mobileprovision
meu integrate app.apk --no-sign --output dist/unsigned.apk
```

- Android 需要 JDK、Android SDK Build Tools 35+。支持独立 APK，直接追加 MEU AAR 内的 `classes.dex`。默认使用 `~/.android/debug.keystore` 重签，覆盖安装时请使用原签名密钥。自定义签名通过 `--signing-config` 提供，命令不会交互询问密码。
  - 直接编辑二进制 Manifest，仅补充 MEU 所需的 uses-permission、instrumentation 和 provider，保留宿主原有节点和资源 ID。
  - 保留宿主的 `android:extractNativeLibs` 配置。新增的 MEU 原生库不压缩，并按 16 KB 对齐，支持直接从 APK 加载。
- iOS 需要 macOS 和 Xcode。支持 Xcode 构建的 `.app` 目录和已签名的真机 `.ipa`。CLI 用 `CFBundleExecutable` 定位主程序，从 Mach-O 识别平台。模拟器使用 ad hoc 签名。真机需要已签名的输入，默认用原证书指纹匹配钥匙串身份并复用内嵌描述文件。指定的签名身份直接交给 `codesign`，指定的描述文件直接替换内嵌文件。CLI 仅签署两个 MEU 动态库和主应用，保留主应用原权限，不预检签名材料兼容性或自动迁移团队。
- 集成不改变应用的调试标记，签名成功不保证 LLDB 或 JVMTI 可以附加。
- `--no-sign` 与签名选项互斥，安装前由外部系统完成签名。
  - iOS 外部签名系统从原始 `.app` 或输出 IPA 根目录的 `MEU-Entitlements.plist` 读取权限。应先签署新增的两个动态库，再用原权限签署主应用。`embedded.mobileprovision` 中的授权范围不能替代主应用的实际权限。

Android 自定义签名文件采用 UTF-8，每行一个 `key=value`，以下四项必填。`storeFile` 可以是绝对路径或相对于配置文件所在目录的路径。请勿将含密码的文件提交到版本库。

```properties
storeFile=keystore/development.jks
storePassword=<store-password>
keyAlias=development
keyPassword=<key-password>
```

## 设计与架构

除本地打包命令外，CLI 是后台服务的薄客户端，只负责命令行参数转换、请求发送和结果输出。不依赖 `src/server/` 模块，不直接调用 Frida，也不持有 App 会话。

### 模块职责

```text
src/cli/
├── main.js           创建客户端并启动 CLI
├── run.js            参数解析、help、输出和退出码
├── server/
│   └── index.js      start/stop/restart/status 参数与分发
├── session/
│   ├── index.js      会话子命令路由
│   ├── connect.js    建立或复用会话
│   ├── list.js       查询会话，不自动启动后台
│   ├── close.js      关闭会话
│   └── progress.js   stderr 阶段提示及等待计时
├── test/             查找测试文件、管理测试会话、展示进度和汇总报告
└── exec/index.js     模块参数和 JSON 实参解析
```

`run.js` 使用 Map 选择命令。命令模块提供 `options`、`help` 和 `params(values, positionals)`。入口向命令传入客户端，测试通过独立入口注入隔离的传输配置。connect/close 映射到 session 命令；exec 声明自己的网络方法名及位置参数支持，不引入命令注册框架或连接池。

### 通信机制

```text
CLI → src/server/transport（WebSocket、请求分发）→ 命令处理 → sessions 模块 → Frida/App
CLI ← WebSocket ← {id, ok, result, error}
```

CLI 和 MCP 共用仓库根目录下的 `src/client/request.js` 和 `src/client/lifecycle.js`。每次调用连接 `ws://127.0.0.1:48484`，发送一条请求，等待对应响应：

```js
{ id, protocolVersion: 2, method: 'session.connect', params: { platform, deviceId, appId } }
{ id, protocolVersion: 2, method: 'session.close', params: { sessionId } }
```

`id` 由客户端生成，用于匹配响应。`connect` 连接目标或复用已有会话；`close` 省略 sessionId 时，由后台关闭唯一会话。没有会话时返回 `{"closed":false}`。有多条记录时要求指定 ID。唯一记录尚在初始化时提示等待 connect 完成，不阻塞等待。后台响应格式为 `{id, ok, result, error}`。

### 生命周期与错误处理

CLI 的 WebSocket 是短连接，后台持有的 App 会话独立于客户端连接。CLI 退出不会关闭 App 会话；显式 close、环境失联或后台退出时由后台清理。

收到响应或发生错误后，客户端清除定时器、断开 WebSocket。入口输出结果并设置 `process.exitCode`，待剩余 I/O 处理完成后 Node 自然退出，不调用 `process.exit()` 强制结束。

除帮助、版本和测试汇总外，CLI 向 stdout 写入一行 JSON 对象。成功退出码为 0，失败为 1。失败时读取顶层 `error.code` 和 `error.message`。

每个命令模块自行定义成功输出。后台结果已经符合 CLI 约定时直接透传，需要转换时由模块导出 `output(result, params)`。例如，drive 返回 `{"ok":true}`，inspect ui visible 返回 `{"visible":false}`，connect 只返回 sessionId 和 reused。顶层 `error` 保留给失败信息，inspect 采集失败时可同时保留已有的 data。exec 用 `{result}` 隔离脚本自定义字段。新增命令无需在入口中添加输出分支。

普通请求默认等待 5 秒；connect 为 360 秒，以覆盖 iOS App runtime 加载及 Runner 首次构建和启动。connect 在发送目标前检查后台协议。close/exec 仅在连接被拒绝、命令尚未发送时自动启动后台。后台启动最多等待 5 秒。已发送的操作不重试；超时或连接中断不代表后台取消操作。

后台使用当前 Node 可执行文件启动 src/server/main.js，独立于 CLI 和终端存活。日志追加到系统临时目录的 meu-server-48484.log，正常启动不额外打印提示，启动失败时日志路径包含在 JSON 错误中。多个 CLI 同时启动时，由端口绑定保证只有一个后台成功监听。help 和参数错误不会启动后台；close 只关闭会话，不退出后台。仍可手动运行 npm run start:server 来前台调试。

## connect 进度

Android 的 `session connect` 需要 server 能通过 adb 访问指定设备。已运行的 App 按主进程 PID 检查活动 Instrumentation。已有会话时直接复用，否则以 `am instrument --no-restart` 启用后复用原进程。冷启动时，server 使用 Android 集成库在宿主 APK 中声明的 Instrumentation，再打开该包的 launcher Activity。

iOS connect 默认将阶段提示写入 stderr，可用 `--no-progress` 关闭。Android 默认关闭，可用 `--progress` 开启。stdout 只输出最终 JSON。App 与 Runner 并行显示，等待期间每约 5 秒检查并提示尚未完成的阶段，不估算百分比。

```bash
meu session connect --platform ios --device <udid> --app <bundle-id> > result.json
```

阶段来自后台实时通知，等待时间由 CLI 计算，不代表后台健康检查。复用正在初始化的会话时只提示等待已有任务，不重放其阶段。最终成功、失败或断连后停止提示；断连不取消后台连接任务。

## 后台和会话查询

```bash
meu server start
meu server status
meu session list
meu server restart
meu server stop
```

后台协议不兼容时返回 `INCOMPATIBLE_SERVER`。运行 `meu server restart` 可重启后台，这会关闭所有会话。

`server status` 只查询状态，不触发重启。stop 未运行时直接成功，status 未运行时成功返回 running:false。session list 不启动后台，只列出就绪会话的 sessionId、platform、deviceId 和 appId。没有就绪会话时返回 `{"sessions":[]}`。

server.stop 直接进入与进程信号相同的 shutdown → stop 流程，不保证返回普通请求响应。清理期间保留监听端口，新请求返回 SERVER_STOPPING；清理结束再关闭端口和连接。CLI 将该命令的断连视为关闭过程的一部分，再检查端口，只有确认停止监听才输出 running:false；总等待约 20 秒，后台自身有 15 秒关闭期限。其他请求错误或等待超时时不继续重启。restart 不恢复会话，需重新 connect。

CLI 确认的是后台停止监听，不能据此确认所有资源释放成功：清理失败或强制退出也会释放端口。清理结果记录在后台日志中，失败时后台以非零状态退出。

## exec

iOS connect 并行加载 App runtime/SDK 和启动 XCTest Runner，两边就绪后绑定 App；App runtime 通过 LLDB 加载并 detach；exec 中的 drive 输入操作通过 Runner 执行。需提前启动设备并安装含 MEU 原生库的 App，无需手动运行加载脚本。Runner 从 `$MEU_HOME/ios/<runner version>/runner`（默认 `~/.meu`）读取，版本由 `src/server/ios/runner/version` 文件独立维护，不取 npm 包版本。一台设备同时只支持一个 Runner 会话；先 close 后切换 App。

后台读取设备签名配置，管理 Runner 构建、进程和连接。真机与模拟器使用相同的连接命令。

```bash
meu session connect --platform ios --device <udid> --app <bundle-id>
```

先连接目标会话，再执行合法 ES Module，默认调用其 default 导出：

```js
export default async function(args) {
  return { id: args.id, runtime: runtimeStatus() };
}
```

```bash
node src/cli/main.js exec ./probe.js --args '{"id":"123"}'
node src/cli/main.js exec './probe.js#inspect' --session <sessionId>
node src/cli/main.js exec 'export default function() { return runtimeStatus(); }'
```

- 传入完整模块源码或文件引用（例如 `./probe.js#inspect`）。后台按调用方工作目录解析相对文件路径；后台读取文件，以实际读取时的内容为准，要求两者共享文件系统。
- 文件引用通过 `#名称` 指定导出函数，省略时调用 default；`--args` 为一个 JSON 参数，不是位置参数数组。传入 `[1,2]` 时函数收到一个数组；省略时不传参数，显式传入 null 时函数收到一个 null。
- 省略 `--session` 时选择唯一 ready 会话；没有或有多个可用会话时报错。
- 入口每次重新执行。导入的模块按磁盘绝对路径在会话中共享，修改已加载的依赖后需重建会话。若依赖的顶层代码抛错，Frida 也可能已占用模块名，此时修复文件后需重建会话。
- 支持相对路径的静态 import 和转导出，例如 `import { read } from "../lib/state.js"`。路径从导入文件所在目录解析，内联入口从调用方工作目录解析。依赖须显式写出 .js 或 .mjs；循环依赖、包名、Node 内置模块及动态 import() 会报错。
- SDK 先通过 loadModule 加载入口，再通过 callModule 调用导出函数并返回结果，后台直接放入 result，不额外 stringify/parse。循环引用、BigInt 等不可序列化值仍报错。不额外转换 Java/ObjC 对象，不把 console 日志附加到返回值。
- 加载、调用、序列化异常返回 error。超时不等于取消，不自动重试；相同会话正在执行时返回 SESSION_BUSY。
- 加载后的模块保留到会话释放；不提供单模块卸载。Host 操作仍以当前后台已接入的能力为限。

修改 SDK 后需重新构建并重建会话，旧会话不会自动获得新的 RPC 入口。

## 截图与产物

```bash
meu exec 'export default async function() { return await inspect.ui.screenshotWindow(); }'
meu exec 'export default async function() { return await inspect.ui.screenshotElementInWindow("api.menu.input"); }'
```

第二条为 iOS 示例。截图返回绝对 filePath，文件位于系统临时目录 meu/<uuid>/screenshots；close 或后台退出后仍保留。file.write 接收 Frida 二进制数据，只写入该 Session 的产物目录。

文件脚本和内联模块 都可以通过 Test.create() 的截图断言使用相对基准图路径：

```js
export default async function() {
  const { expect } = Test.create();
  await expect('api.menu.input').toMatchElementScreenshot('./baseline/input.png');
  return { matches: true };
}
```

相对基准路径统一基于执行 CLI 时的当前工作目录，由 CLI 通过 `cwd` 参数传给后台，与脚本文件位置无关。绝对路径直接使用。截图差异超出 maxDiffPixelRatio 或尺寸不一致会导致断言失败。

## drive

连接 App 后，使用 `meu drive <动作> --target <目标>`。单会话可省略
`--session`，多会话使用 `--session <id>`。例如在 iOS 上：

```bash
meu drive input --target 'search.field' --text 'phone' &&
meu drive click --target 'search.submit' &&
meu drive wait --target 'search.results' --state visible --timeout-ms 5000
```

Android 元素标识用 `R.id.search_button`。两端均接受 JSON 路径数组，
输入动作还可以用坐标，例如 `--target '{"x":180,"y":320}'`。
`hidden` 要求元素存在且不可见。输入操作完成和等待条件满足分别返回结果；
任一操作失败时退出码为 1。完整参数见 `meu drive --help`。

CLI 将动作和参数编码为结构化命令，例如
`{name:"drive", action:"click", target:"search.submit"}`。
后台按 session 选择 App，将整条命令交给 SDK 的 `execCommand(command)` RPC。
SDK 在 App 内分发动作、解析 Android 资源名并返回执行结果。

## override method

在当前会话的 SDK 中安装方法覆盖，返回 `overrideId`。
`--return` 接受 JSON 固定值；`--return-js` 接受同步函数，两者选一个。
可选的 `--filter-js` 接收相同的原方法实参，只有返回布尔值 true 才执行替换。
所有 `--xxx-js` 都接受导出同步 default 函数的完整模块源码，或 `./hooks.js#函数名` 形式的文件引用。省略函数名时使用 default。每个 JS 参数都像 exec 一样加载新的入口模块，即使多个参数引用同一文件。已安装的回调在后续命中时保留自己的入口状态；通过 import 引入的依赖仍在会话内共享。

```bash
meu override method --class com.agenteasyuse.mobileeasyuse.apidemo.state.SdkFixtureState \
  --method single --argument-types '["java.lang.String"]' \
  --filter-js 'export default v => String(v) === "keep"' --return-js 'export default v => "changed:" + String(v)'
meu override remove <overrideId>
```

iOS 用 `--selector='- methodName:'` 或 `--selector '+ methodName:'` 指定方法；
回调遵循 SDK 的原生 ABI。多会话时各命令使用相同的 `--session <id>`。

## override field

Android 静态字段接受 JSON 值（`--value`）或在 App 内执行一次的同步无参函数（`--value-js`）。
函数可返回与字段类型兼容的 Java 对象。安装成功后返回 overrideId，使用
`override remove` 或正常关闭会话可写回安装时保存的旧值。

```bash
meu override field --class com.agenteasyuse.mobileeasyuse.apidemo.state.OverrideFieldsFixture \
  --field staticRegion --value-js 'export default () => Java.use("java.lang.String").$new("JP")'
```

## 共享会话 MCP

MCP 的启动配置、会话工具和页面操作示例见 [MCP 使用说明](../mcp/README.md)。
