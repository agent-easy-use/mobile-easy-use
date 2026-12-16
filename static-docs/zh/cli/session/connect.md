# meu session connect

连接已准备好的 App 端点。设备、应用和端点相同时，返回已有会话。

Android 应用安装后，先确认 ADB 可访问设备，并准备端口转发。连接时 MEU 会启动应用或使用已运行的主进程。安装与转发示例见[双端集成指南](../../intro/integration.md)。

## 示例

```sh
meu session connect --platform android \
  --device emulator-5556 \
  --app com.agenteasyuse.mobileeasyuse.apidemo \
  --endpoint 127.0.0.1:28484
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--platform` | 必填 | android 或 ios。 |
| `--device` | 必填 | 设备标识；iOS 使用 UDID。 |
| `--app` | 必填 | Android 应用 ID 或 iOS bundle ID。 |
| `--endpoint` | 必填 | App 端点，例如 `127.0.0.1:28484` 或 `[::1]:28484`。 |
| `--progress` | 可选 | 启用连接进度，写入 stderr。iOS 默认开启。 |
| `--no-progress` | 可选 | 关闭进度；同时指定两个进度选项时优先关闭。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.sessionId` | string | 后续操作使用的会话 ID。 |
| `result.platform` | string | android 或 ios。 |
| `result.deviceId` | string | 连接的设备。 |
| `result.appId` | string | 连接的应用。 |
| `result.endpoint` | object | 应用端点，含 host 和 port。 |
| `result.reused` | boolean | true 表示复用了同一目标的会话。 |

App 的 `--endpoint` 与本机后台的 `--port` 分别配置。已有会话使用不同端点时会收到 `TARGET_CONFLICT`；端点被另一目标占用时会收到 `ENDPOINT_IN_USE`。
