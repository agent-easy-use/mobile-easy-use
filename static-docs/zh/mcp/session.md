# session

连接已接入 MEU 的应用，并在后续调用中复用同一会话。

## 常见调用

调用 `session.connect`，将应用 ID 换成实际值。只有一台可用 Android 设备时，可省略 `device`。

```json
{"platform":"android","app":"com.example.shop"}
```

新建会话时返回的 `structuredContent` 示例

```json
{
  "sessionId": "s-k7m2",
  "platform": "android",
  "deviceId": "emulator-5554",
  "appId": "com.example.shop",
  "reused": false
}
```

有多个就绪会话时，将返回的 `sessionId` 作为后续调用的 `session` 参数。

## 会话工具

| 工具 | 用途 |
| --- | --- |
| [session.connect](#connect) | 连接应用，或复用已有连接 |
| [session.list](#list) | 查看会话状态和 ID |
| [session.close](#close) | 关闭会话并释放资源 |

下文返回值位于 `structuredContent`。业务调用失败时检查 `isError`。

## session.connect {#connect}

连接已集成 MEU 的 App。同一设备上的同一 App 会复用已有会话。

首次连接时，MEU 会启动 iOS App，已在运行的 App 会重新启动。后续连接会尽可能复用原进程。

指定平台上只有一台可用设备时，MEU 会自动选择它。若有多台，请通过 `device` 指定设备。

### 使用示例

有多台可用设备时，传入设备序列号或 UDID。

```json
{"platform":"android","device":"emulator-5554","app":"com.example.shop"}
```

### 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `platform` | 必填 | android 或 ios。 |
| `device` | 可选 | Android 序列号或 iOS UDID。 |
| `app` | 必填 | Android 应用 ID 或 iOS bundle ID。 |
| `progress` | 可选 | 启用连接进度，写入 stderr。iOS 默认开启。 |
| `no-progress` | 可选 | 关闭进度；同时指定两个进度选项时优先关闭。 |

### 返回

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.sessionId` | string | 后续操作使用的会话 ID。 |
| `structuredContent.platform` | string | android 或 ios。 |
| `structuredContent.deviceId` | string | 连接的设备。 |
| `structuredContent.appId` | string | 连接的应用。 |
| `structuredContent.reused` | boolean | true 表示复用了同一目标的会话。 |

指定平台上有多台可用设备且未指定 `device` 时，MEU 返回 `MULTIPLE_DEVICES` 和候选设备列表。出现 `TARGET_CONFLICT` 时，先关闭冲突的会话。

遇到 `DEVICE_UNAVAILABLE` 时，查看[设备准备指南](../intro/device.md)，或在终端运行 `meu help device` 获取 USB 和无线调试步骤。

## session.list {#list}

列出该后台持有的会话，包括正在连接的记录。

### 使用示例

```json
{}
```

有一条就绪会话时返回的 `structuredContent` 示例

```json
{
  "sessions": [
    {
      "sessionId": "s-k7m2",
      "platform": "android",
      "deviceId": "emulator-5554",
      "appId": "com.example.shop",
      "state": "ready",
      "busy": false
    }
  ]
}
```

### 返回

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.sessions` | array | 会话列表，每个元素是一条会话记录。 |
| `structuredContent.sessions[].sessionId` | string | 会话 ID，连接中的记录可缺省。 |
| `structuredContent.sessions[].state` | string | 会话状态，如 connecting、ready 或 closing。 |
| `structuredContent.sessions[].platform` | string | 应用所在平台。 |
| `structuredContent.sessions[].deviceId` | string | 设备标识。 |
| `structuredContent.sessions[].appId` | string | 应用标识。 |

## session.close {#close}

使用 `session.list` 返回的会话 ID 关闭指定会话。

在 iOS 上，关闭会话后，App 和 XCTest 会继续运行，方便你重新连接。停止 MEU 后台或在同一设备上连接其他 App 时，XCTest 会结束，原 App 也可能随之退出。

### 使用示例

```json
{"session":"s-k7m2"}
```

关闭成功时，`structuredContent` 为 `{"closed":true}`。

### 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `session` | 可选 | 关闭的会话 ID。后台有多条会话记录时必填，正在连接的记录也计入总数。 |

### 返回

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.closed` | boolean | 成功关闭为 true。没有会话或指定的 ID 不存在时为 false。 |
