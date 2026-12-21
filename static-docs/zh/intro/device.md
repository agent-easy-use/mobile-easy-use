# 准备调试设备

先确认运行 MEU 的电脑可以调试目标设备。连接应用前，请[安装已集成 MEU 的应用](./integration.md#install)。设备配对和授权由你完成，MEU 负责启动或复用应用。

指定平台上只有一台可用设备时，MEU 会自动选择它。若有多台，请用 CLI 的 `--device` 或 MCP 的 `device` 指定目标。iOS 的候选设备包括已连接的真机和已启动的模拟器。

在终端执行 `meu help device` 可离线查看指南。MCP 客户端可以调用 `help`，传入 `{"topic":"device"}`，从 `structuredContent.guide` 读取指南。

## Android

- **模拟器**。在 Android Studio 的 Device Manager 中启动虚拟设备。
- **USB 真机**。在开发者选项中开启 USB 调试，连接电脑，解锁手机并允许该电脑调试。
- **无线真机**。Android 11 及以上版本可以无线配对。让手机和电脑接入同一 Wi-Fi，在开发者选项中开启无线调试，选择「使用配对码配对设备」。运行 `adb pair <IP>:<配对端口>`，按提示输入配对码。如果设备没有自动出现，执行 `adb connect <IP>:<连接端口>`。连接端口以无线调试主页面为准，可能与配对端口不同。详见 [Android 无线调试指南](https://developer.android.com/tools/adb#connect-to-a-device-over-wi-fi)。

执行 `adb devices -l`，复制目标设备所在行第一列的标识。设备状态应为 `device`。如果显示 `unauthorized`，在手机上允许调试。如果显示 `offline`，重新连接后再检查。

```sh
meu session connect --platform android --device <device-id> --app com.example.demo
```

## iOS 模拟器

执行 `xcrun simctl list devices available` 查看可用设备。用 `xcrun simctl boot <udid>` 启动尚未运行的模拟器，再从 `xcrun simctl list devices booted` 获取 UDID。

```sh
meu session connect --platform ios --device <udid> --app com.example.demo
```

## iPhone 或 iPad

在 Xcode 中配对设备，在设备上信任 Mac 并开启开发者模式。配对后使用无线调试时，让设备和 Mac 接入同一个启用了 IPv6 的 Wi-Fi 网络。详见 [Apple 设备配对指南](https://developer.apple.com/documentation/xcode/managing-your-simulated-and-physical-devices-in-device-hub/)。

运行 `xcrun devicectl list devices`，找到状态为 `connected` 的目标真机。在 `Identifier` 列中，只复制 `(UDID)` 标记前的硬件 UDID。

```sh
meu session connect --platform ios --device <udid> --app com.example.demo
```

如果 LLDB 无法附加，请检查应用是否使用开发签名，以及是否已有其他调试器附加。Runner 安装失败时，检查 [Runner 签名](./integration.md#ios-device)和设备对应的描述文件。
