# meu session connect

连接已集成 MEU 的 App。同一设备上的同一 App 会复用已有会话。

首次连接时，MEU 会启动 iOS App，已在运行的 App 会重新启动。后续连接会尽可能复用原进程。

指定平台上只有一台可用设备时，MEU 会自动选择它。若有多台，请通过 `--device` 指定设备。

## 示例

将 `com.example.shop` 换成已安装的应用 ID。

```sh
meu session connect --platform android --app com.example.shop
```

返回示例

```json
{"sessionId":"s-k7m2","reused":false}
```

多台 Android 设备可用时，添加 `--device emulator-5554`，并将示例值换成 `adb devices -l` 显示的序列号。

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--platform` | 必填 | android 或 ios。 |
| `--device` | 可选 | Android 序列号或 iOS UDID。 |
| `--app` | 必填 | Android 应用 ID 或 iOS bundle ID。 |
| `--progress` | 可选 | 启用连接进度，写入 stderr。iOS 默认开启。 |
| `--no-progress` | 可选 | 关闭进度；同时指定两个进度选项时优先关闭。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `sessionId` | string | 后续操作使用的会话 ID，以 `s-` 开头，后接 4 位小写字母或数字，例如 `s-k7m2`。 |
| `reused` | boolean | true 表示复用了同一目标的会话。 |

指定平台上有多台可用设备且未指定 `--device` 时，MEU 返回 `MULTIPLE_DEVICES` 和候选设备列表。出现 `TARGET_CONFLICT` 时，先关闭冲突的会话。

遇到 `DEVICE_UNAVAILABLE` 时，查看[设备准备指南](../../intro/device.md)，或使用 `meu help device` 获取 USB 和无线调试步骤。
