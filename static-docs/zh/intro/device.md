# 准备调试设备

先确认运行 MEU 的电脑可以调试目标设备。连接应用前，请[安装已集成 MEU 的应用](./integration.md#install)。设备配对和授权由你完成，MEU 负责启动或复用应用。

指定平台只有一台可用设备时，选择对应平台的命令，换上自己的应用 ID。

```sh
meu session connect --platform android --app com.example.demo
```

```sh
meu session connect --platform ios --app com.example.demo
```

有多台可用设备时，用 CLI 的 `--device` 或 MCP 的 `device` 指定目标。iOS 同时计入已启动的模拟器和已连接的真机。将下文的 `emulator-5554` 或 `YOUR_UDID` 换成实际设备 ID。可运行 `meu help device` 查看离线指南。

## Android

- **模拟器**。启动 Android 虚拟设备（AVD）。
- **USB 真机**。在开发者选项中开启 USB 调试，连接电脑，解锁手机并允许该电脑调试。
- **无线真机**。Android 11 及以上版本可以无线配对。让手机和电脑接入同一 Wi-Fi，在开发者选项中开启无线调试，选择「使用配对码配对设备」。运行 `adb pair <IP>:<配对端口>`，按提示输入配对码。如果设备没有自动出现，执行 `adb connect <IP>:<连接端口>`。连接端口以无线调试主页面为准，可能与配对端口不同。详见 [Android 无线调试指南](https://developer.android.com/tools/adb#connect-to-a-device-over-wi-fi)。

执行 `adb devices -l`，复制目标设备所在行第一列的标识。设备状态应为 `device`。如果显示 `unauthorized`，在手机上允许调试。如果显示 `offline`，重新连接后再检查。

```sh
meu session connect --platform android --device emulator-5554 --app com.example.demo
```

## iOS

首次连接时，如果 App 已在运行，MEU 会重新启动它。

### iOS 模拟器

执行 `xcrun simctl list devices available` 查看可用设备。用 `xcrun simctl boot <udid>` 启动尚未运行的模拟器，再从 `xcrun simctl list devices booted` 获取 UDID。

```sh
meu session connect --platform ios --device "YOUR_UDID" --app com.example.demo
```

### iPhone 或 iPad

在 Xcode 中配对设备，在设备上信任 Mac 并开启开发者模式。配对后使用无线调试时，让设备和 Mac 接入同一个启用了 IPv6 的 Wi-Fi 网络。详见 [Apple 设备配对指南](https://developer.apple.com/documentation/xcode/managing-your-simulated-and-physical-devices-in-device-hub/)。

MEU 使用 XCTest 进行 UI 自动化。建议在「设置 → 开发者」中打开「启用 UI 自动化」。

运行 `xcrun devicectl list devices`，找到状态为 `connected` 的目标真机。在 `Identifier` 列中，只复制 `(UDID)` 标记前的硬件 UDID。

```sh
meu session connect --platform ios --device "YOUR_UDID" --app com.example.demo
```

若 LLDB 无法附加，请确认 App 使用了开发签名，并断开其他调试器。
