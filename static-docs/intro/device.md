# Prepare a device

Confirm that the computer running MEU can debug the device. Before connecting, [install the app with MEU integrated](./integration.md#install). MEU starts or reuses the app. You handle device pairing and authorization.

If only one device is available on the platform, use the command for your platform with your app ID.

```sh
meu session connect --platform android --app com.example.demo
```

```sh
meu session connect --platform ios --app com.example.demo
```

With several devices, specify `--device` in the CLI or `device` in MCP. iOS includes both booted simulators and connected devices. Replace `emulator-5554` or `YOUR_UDID` below with your device ID. Run `meu help device` for offline instructions.

## Android

- **Emulator** — Start an Android virtual device (AVD).
- **USB** — Enable USB debugging in Developer options, connect the phone, unlock it and approve the computer.
- **Wi-Fi** — On Android 11 or later, connect both devices to the same Wi-Fi network. Under Developer options, enable Wireless debugging and choose **Pair device with pairing code**. Run `adb pair <ip>:<pairing-port>` and enter the code when prompted. If the phone does not appear in the device list, run `adb connect <ip>:<connection-port>`. Use the connection port on the main Wireless debugging screen. It may differ from the pairing port. See [Android's wireless debugging guide](https://developer.android.com/tools/adb#connect-to-a-device-over-wi-fi).

Run `adb devices -l`. Copy the first column of the intended row in state `device`. For `unauthorized`, approve the debugging prompt. For `offline`, reconnect and check again.

```sh
meu session connect --platform android --device emulator-5554 --app com.example.demo
```

## iOS

On first connection, MEU restarts the app if it’s already running.

### iOS Simulator

Run `xcrun simctl list devices available` and boot a stopped simulator with `xcrun simctl boot <udid>`. Copy the UDID from `xcrun simctl list devices booted`.

```sh
meu session connect --platform ios --device "YOUR_UDID" --app com.example.demo
```

### iPhone or iPad

Pair the device with Xcode, trust the Mac and enable Developer Mode. For wireless debugging after pairing, use the same Wi-Fi network with IPv6 enabled. Check [Apple's device pairing guide](https://developer.apple.com/documentation/xcode/managing-your-simulated-and-physical-devices-in-device-hub/).

MEU uses XCTest for UI automation. We recommend turning on **Enable UI Automation** in **Settings → Developer**.

Run `xcrun devicectl list devices` and find the physical device in the `connected` state. In the `Identifier` column, copy only the hardware UDID that precedes the `(UDID)` label.

```sh
meu session connect --platform ios --device "YOUR_UDID" --app com.example.demo
```

If LLDB cannot attach, check development signing and disconnect other debuggers.
