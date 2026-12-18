# session

连接已接入 MEU 的应用，并在后续调用中复用同一会话。

## 常见调用

调用 `session.list` 查看已有应用会话，找到后续操作要使用的会话 ID。

```json
{}
```

## 会话工具

| 工具 | 用途 |
| --- | --- |
| [session.connect](#connect) | 连接应用，或复用已有连接 |
| [session.list](#list) | 查看会话状态和 ID |
| [session.close](#close) | 关闭会话并释放资源 |

三个工具都可传整数 `port` 选择后台。

下文返回值位于 `structuredContent`。业务调用失败时检查 `isError`。

## session.connect {#connect}

连接已准备好的 App 端点。设备、应用和端点相同时，返回已有会话。

Android 应用安装后，先确认 ADB 可访问设备，并准备端口转发。连接时 MEU 会启动应用或使用已运行的主进程。安装与转发示例见[双端集成指南](../intro/integration.md)。

### 使用示例

```json
{
  "platform": "android",
  "device": "emulator-5556",
  "app": "com.agenteasyuse.mobileeasyuse.apidemo",
  "endpoint": "127.0.0.1:28484"
}
```

### 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `platform` | 必填 | android 或 ios。 |
| `device` | 必填 | 设备标识；iOS 使用 UDID。 |
| `app` | 必填 | Android 应用 ID 或 iOS bundle ID。 |
| `endpoint` | 必填 | App 端点，例如 `127.0.0.1:28484` 或 `[::1]:28484`。 也接受对象，例 `{"port":28484}`，默认 host 为 127.0.0.1。 |
| `progress` | 可选 | 启用连接进度，写入 stderr。iOS 默认开启。 |
| `no-progress` | 可选 | 关闭进度；同时指定两个进度选项时优先关闭。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

### 返回

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.sessionId` | string | 后续操作使用的会话 ID。 |
| `structuredContent.platform` | string | android 或 ios。 |
| `structuredContent.deviceId` | string | 连接的设备。 |
| `structuredContent.appId` | string | 连接的应用。 |
| `structuredContent.endpoint` | object | 应用端点，含 host 和 port。 |
| `structuredContent.reused` | boolean | true 表示复用了同一目标的会话。 |

已有会话使用不同端点时会收到 `TARGET_CONFLICT`；端点被另一目标占用时会收到 `ENDPOINT_IN_USE`。

## session.list {#list}

列出该后台持有的会话，包括正在连接的记录。

### 使用示例

```json
{}
```

### 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

### 返回

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.sessions` | array | 会话列表，每个元素是一条会话记录。 |
| `structuredContent.sessions[].sessionId` | string | 会话 ID，连接中的记录可缺省。 |
| `structuredContent.sessions[].state` | string | 会话状态，如 connecting、ready 或 closing。 |
| `structuredContent.sessions[].platform` | string | 应用所在平台。 |
| `structuredContent.sessions[].deviceId` | string | 设备标识。 |
| `structuredContent.sessions[].appId` | string | 应用标识。 |
| `structuredContent.sessions[].endpoint` | object | 应用端点，含 host 和 port。 |

## session.close {#close}

关闭指定会话，并释放该应用连接占用的资源。请将示例中的 ID 替换为 list 返回的会话 ID。

### 使用示例

```json
{
  "session": "SESSION_ID"
}
```

### 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `session` | 可选 | 关闭的会话 ID。后台有多条会话记录时必填，正在连接的记录也计入总数。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

### 返回

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.closed` | boolean | 成功关闭为 true。没有会话或指定的 ID 不存在时为 false。 |
