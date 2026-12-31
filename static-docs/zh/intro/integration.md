# 将 MEU 集成到应用

使用 [MEU CLI](../index.md#quick-start) 直接处理编译好的应用，无需修改项目。CLI 会自动下载缺失的依赖，保留原始构建产物。

## 1. 集成应用 {#integrate}

### Android

准备独立 APK，并安装 JDK 和 Android SDK Build Tools 35 或更高版本。MEU 直接使用 AAR 中预编译的 DEX。

```sh
meu integrate app.apk
```

默认使用 `~/.android/debug.keystore` 签名。覆盖安装时请使用原签名密钥。使用其他密钥时，添加 `--signing-config ./keystore.properties`。这个 UTF-8 文件需包含 `storeFile`、`storePassword`、`keyAlias` 和 `keyPassword`。相对路径以配置文件所在目录为基准。请勿将该文件提交到版本库。

### iOS

在安装了 Xcode 的 Mac 上，使用为目标模拟器或真机构建的 `.app` 目录。

```sh
meu integrate MyApp.app
```

模拟器使用临时签名（ad hoc）。真机需要已签名的应用，MEU 默认复用钥匙串中的原签名身份和应用内嵌的描述文件。可用 `--identity <名称或 SHA1>` 指定签名身份，用 `--profile <路径>` 指定描述文件。

### 输出与签名

命令返回的 `output` 和 `signed` 分别表示输出路径和签名状态。MEU 默认在原目录生成 `app-meu.apk` 或 `MyApp-meu.app`，成功后覆盖同名输出。可用 `--output <路径>` 指定其他位置。

如需交给外部系统签名，添加 `--no-sign`，在安装前完成签名。iOS 需先签署新增的两个动态库和 `PlugIns/MEUTestHost.xctest`，再用原始 `.app` 的权限声明签署主应用。

## 2. 检查集成结果 {#check}

根据平台检查生成的产物。如果命令提示应用已集成 MEU，直接检查原始产物。

```sh
meu integrate app-meu.apk --check
meu integrate MyApp-meu.app --check
```

返回 `{"integrated":true}` 表示 MEU 文件齐全。接下来[安装并连接 App](#install)，完成验证。

- 如果 `integrated` 为 `false`，请确认检查的是集成后的产物。
- 如果返回 `INCOMPLETE_INTEGRATION`，请用未集成 MEU 的原始构建产物重新执行 `meu integrate`。如果采用源码集成，请[重新准备集成文件并构建 App](#source)。

## 3. 安装并连接 {#install}

[准备调试设备](./device.md)后安装已签名的产物。自定义输出或从源码构建时，安装命令中的路径以实际产物为准。将 `com.example.demo` 替换为实际的应用 ID 或 Bundle ID。指定平台只有一台可用设备时，MEU 会自动选择。多台设备可用时，在 `meu session connect` 后添加 `--device <序列号或 UDID>`。

### Android

```sh
adb install -r app-meu.apk
meu session connect --platform android --app com.example.demo
```

连接多台 Android 设备时，用 `adb -s <序列号> install -r app-meu.apk` 指定安装目标。

### iOS {#install-ios}

首次连接时，MEU 会启动 App，已在运行的 App 会重新启动。后续连接会尽可能复用原进程。

#### iOS 模拟器

只启动了一台模拟器时可用 `booted`。如果启动了多台，将 `booted` 换成目标模拟器的 UDID。

```sh
xcrun simctl install booted MyApp-meu.app
meu session connect --platform ios --app com.example.demo
```

#### iPhone 或 iPad {#ios-device}

真机调试请使用开发签名，并确保 Xcode 可以在该设备上调试 App。

将 `YOUR_UDID` 替换为[真机 UDID](./device.md)。

```sh
xcrun devicectl device install app --device "YOUR_UDID" MyApp-meu.app
meu session connect --platform ios --app com.example.demo
```

### 连接结果 {#verify}

`meu session connect` 成功返回 `sessionId` 即完成验证。新建会话时，MEU 会自动检查运行时是否可用，并核对平台和应用 ID。如果 `reused` 为 `true`，MEU 会复用已有会话，跳过这些检查。

你可以继续使用 CLI，或[在 MCP 中复用会话](../mcp/shared-session.md)。如果只为验证新建了会话，用完后可[关闭会话](../cli/session/close.md)。

## 源码集成 {#source}

如果无法直接集成编译产物，或希望指定构建变体每次编译都包含 MEU，可选择 [Android Gradle 集成](./integration-android.md)或 [iOS Xcode / CocoaPods 集成](./integration-ios.md)。已通过 CLI 成功集成的应用可跳过此步骤。
