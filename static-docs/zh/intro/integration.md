# Android 与 iOS 应用集成

iOS 优先使用 Xcode 构建的 `.app` 目录，真机和模拟器使用相同的命令。MEU 根据主程序的 Mach-O 目标平台选择动态库。模拟器使用 ad hoc 签名。真机需要已签名的 App，默认复用原签名身份。

```sh
meu integrate MyApp.app
meu integrate MyApp-meu.app --check
```

已有签名的真机 IPA 时，可执行 `meu integrate MyApp.ipa`。Android 使用独立 APK，执行 `meu integrate app.apk`。输出与原产物格式相同，保存在同一目录下。安装签名后的输出产物再连接。

如果由 Agent 操作，可以在应用工程中告诉它：「用 `meu-integrate` 接入 app 模块的 debug 变体」，或「用 `meu-integrate` 接入 MyApp target 的 InternalDebug 配置」。手动接入按下面对应平台的步骤进行。

## Android：在调试变体中引入 AAR

**1. 获取本地 Maven 仓库。** 在 MEU 源码仓库根目录运行：

```sh
node skills/meu-integrate/scripts/ensure-artifacts.mjs android
```

脚本下载并校验发布产物。记下输出中的 `releaseVersion` 和 `repositoryPath`。应用已有固定版本时，追加 `--version <已固定版本>` 获取同一版本。

**2. 添加仓库和依赖。** 以下以 Kotlin DSL 为例。在应用工程的 `settings.gradle.kts` 中，把本地仓库加入已有的 `dependencyResolutionManagement.repositories`：

```kotlin
val meuHome = System.getenv("MEU_HOME") ?: "${System.getProperty("user.home")}/.meu"

dependencyResolutionManagement {
    repositories {
        // 保留项目已有的仓库
        maven { url = uri("$meuHome/android/maven") }
    }
}
```

在工程的 `gradle.properties` 中添加 `mobileEasyUseRelease=<releaseVersion>`，替换成脚本实际返回的版本。然后在 App 模块的 `build.gradle.kts` 中加入：

```kotlin
val mobileEasyUseRelease: String by project

dependencies {
    debugImplementation("com.agenteasyuse:mobile-easy-use:$mobileEasyUseRelease")
}
```

如果只接入某个 flavor，例如 `internalDebug`，使用对应配置 `add("internalDebugImplementation", …)`。AAR 中的初始化 Provider 会在 `Application.onCreate()` 前启动运行时。

**3. 安装并连接。** 在应用工程根目录执行实际变体的安装任务（例如 `./gradlew :app:installDebug`），并确认调试 APK 的合并清单包含 MEU 集成库声明的 Instrumentation。用 `adb devices` 确认设备可访问。

```sh
meu session connect --platform android --device <设备ID> \
  --app <applicationId>
```

连接时，MEU 会为尚未运行的应用启动 Instrumentation 并打开入口 Activity。应用已运行时，MEU 在现有主进程中复用或启用 Instrumentation，保留当前页面。

## iOS：把运行库嵌入 App target

**1. 准备产物。** 在 MEU 源码仓库根目录运行：

```sh
node skills/meu-integrate/scripts/ensure-artifacts.mjs ios
```

记下输出中的 `releaseVersion`、`integrationPath` 和 `runnerPath`。integrationPath 指向用于构建 App 的集成目录，Runner 用于 XCTest 输入操作。在 macOS 上用 Xcode 构建、签名并安装应用。

**2. 配置 Xcode 构建阶段。** 在 App target 的 Build Settings 中添加 `MEU_HOME = $(HOME)/.meu`（自定义缓存目录时使用实际路径）和 `MEU_VERSION = <releaseVersion>`。在 Build Phases 中的 Compile Sources 之后添加 Run Script。将示例里的 `Debug` 替换为实际的内部调试配置名：

```sh
"${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh" \
  --configuration "Debug"
```

在这个阶段填写以下 Input Files，每行一个：

```text
${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUse.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUseRuntime.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/MobileEasyUseRuntime.config
```

对应的 Output Files 为：

```text
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUse.dylib
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUseRuntime.dylib
${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/MobileEasyUseRuntime.config
```

脚本根据构建目标选择模拟器或真机二进制，将两个动态库复制到 App 的 Frameworks 目录并签名。使用 CocoaPods 的项目也可用 Podfile 的 `script_phase` 添加同一个阶段，然后运行 `pod install`。[CocoaPods 配置示例](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/meu-integrate/ios/integration.md#cocoapods)

**3. 安装并连接。** 用配置好的 scheme 安装 App。真机需要为 XCTest Runner 配置开发签名和覆盖该设备的 provisioning profile。[Runner 签名步骤](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/meu-integrate/ios/references/signing.md#setup)

通过[设备准备指南](./device.md)确认模拟器已启动或真机已连接。多台设备可用时添加 `--device <udid>`。

```sh
meu session connect --platform ios --app <bundle-id>
```

## 验证接入

`connect` 成功后，从 `sessionId` 取出会话 ID。执行一次只读检查，确认脚本在目标 App 内运行：

```sh
meu exec 'export default function () { return runtimeStatus(); }' --session <sessionId>
```

确认命令成功退出，再核对 `result` 中的 `platform`、`appId`、`releaseVersion` 与目标构建一致，且 `available` 为 `true`。验证完成后可在 [MCP 中复用会话](../mcp/shared-session.md)，或通过 [CLI 关闭会话](../cli/session/close.md)。
