# iOS 源码集成

如果无法[直接集成构建产物](./integration.md)，可以在项目中接入 MEU。在 macOS 上选择 App target 和内部调试配置。用 Xcode 或 CocoaPods 添加一次嵌入脚本，避免在生产构建中引入 MEU。

## 1. 准备 iOS 产物

```sh
meu integrate --prepare ios
```

CLI 会自动准备兼容版本。构建时使用与 CLI 相同的 `MEU_HOME`，默认为 `~/.meu`。

将返回的 `releaseVersion` 用作 `MEU_VERSION`。`integrationPath` 包含构建脚本、动态库和预编译的 XCTest 测试包。

## 2. 配置 Xcode 构建阶段

在 App target 的 Build Settings 中添加 `MEU_HOME = $(HOME)/.meu`（自定义缓存目录时使用实际路径）和 `MEU_VERSION = <releaseVersion>`。

如果使用 CocoaPods，请按 [Podfile 示例](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/meu-integrate/ios/integration.md#cocoapods) 配置并运行 `pod install`，然后直接进入第 3 步。

在 Build Phases 中的 Compile Sources 之后添加 Run Script。将示例里的 `Debug` 替换为实际的内部调试配置名。

```sh
"${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh" \
  --configuration "Debug"
```

在这个阶段填写以下 Input Files，每行一个：

```text
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MEUTestHost.xctest
${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUse.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUseRuntime.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/MobileEasyUseRuntime.config
```

对应的 Output Files 为：

```text
${TARGET_BUILD_DIR}/${WRAPPER_NAME}/PlugIns/MEUTestHost.xctest
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUse.dylib
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUseRuntime.dylib
${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/MobileEasyUseRuntime.config
```

脚本会自动选择对应平台的 MEU 文件并嵌入 App。启用代码签名时，脚本也会签署这些文件。

## 3. 构建并检查

用选定的 scheme 和配置构建 App。真机调试需要开发签名和 `get-task-allow = true`。

```sh
meu integrate MyApp.app --check
```

检查通过后，[安装并连接](./integration.md#install)这个构建产物，无需再次集成。
