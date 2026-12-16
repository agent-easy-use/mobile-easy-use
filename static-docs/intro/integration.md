# Android 与 iOS 应用集成

安装 `meu` 后，还需要把 MEU 运行时加入要调试的应用，并将这个构建安装到设备上。Android 通过 Gradle 引入 AAR，iOS 通过 Xcode 构建阶段嵌入运行库。两端接入后都可以用 CLI 或 MCP 建立会话。

如果由 Agent 操作，可以在应用工程中告诉它：「用 `to-android-integrate` 接入 app 模块的 debug 变体」，或「用 `to-ios-integrate` 接入 MyApp target 的 InternalDebug 配置」。手动接入按下面对应平台的步骤进行。

## Android：在调试变体中引入 AAR

**1. 获取本地 Maven 仓库。** 在 MEU 源码仓库根目录运行：

```sh
node skills/to-android-integrate/scripts/ensure-artifacts.mjs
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

**3. 安装并连接。** 在应用工程根目录执行实际变体的安装任务（例如 `./gradlew :app:installDebug`），并确认调试 APK 的合并清单包含 MEU 集成库声明的 Instrumentation。用 `adb devices` 确认设备可访问，再将本机 18484 转发到应用端口 8484。两条命令使用同一设备 ID，连接端点填写转发后的本机地址：

```sh
adb -s <设备ID> forward --no-rebind tcp:18484 tcp:8484
meu session connect --platform android --device <设备ID> \
  --app <applicationId> --endpoint 127.0.0.1:18484
```

连接时，MEU 会为尚未运行的应用启动 Instrumentation 并打开入口 Activity。应用已运行时，MEU 在现有主进程中复用或启用 Instrumentation，保留当前页面。

## iOS：把运行库嵌入 App target

**1. 准备产物。** 在 MEU 源码仓库根目录运行：

```sh
node skills/to-ios-integrate/scripts/ensure-artifacts.mjs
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

脚本根据构建目标选择模拟器或真机二进制，将两个动态库复制到 App 的 Frameworks 目录并签名。使用 CocoaPods 的项目也可用 Podfile 的 `script_phase` 添加同一个阶段，然后运行 `pod install`。[CocoaPods 配置示例](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/to-ios-integrate/SKILL.md#cocoapods)

**3. 安装并连接。** 用刚配置的 scheme 和构建配置安装 App。模拟器和 USB 真机的连接方式不同：

| 目标 | 设备标识 | 端口准备 |
| --- | --- | --- |
| 已启动的模拟器 | Simulator UDID | 直接连接本机 8484 |
| USB 真机 | connect 使用 CoreDevice ID，iproxy 使用硬件 UDID | 将相邻的两个本机端口分别转发给 App 和 XCTest Runner |

模拟器：

```sh
meu session connect --platform ios --device <模拟器UDID> \
  --app <bundle-id> --endpoint 127.0.0.1:8484
```

USB 真机先准备覆盖该设备的开发签名和 provisioning profile，以便安装独立的 XCTest Runner。然后在一个终端运行转发并保持它运行，在另一个终端连接。[Runner 签名步骤](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/to-ios-integrate/references/signing.md#setup)

```sh
iproxy -u <硬件UDID> 28484:8484 28485:8485
```

```sh
meu session connect --platform ios --device <CoreDevice-ID> \
  --app <bundle-id> --endpoint 127.0.0.1:28484
```

## 验证接入

`connect` 成功后，从 `result.sessionId` 取出会话 ID。执行一次只读检查，确认命令能够到达应用；把目标替换为当前页面上已知存在的按钮。

```sh
# Android 使用资源名
meu inspect ui exists --target R.id.submit_button --session <sessionId>

# iOS 使用 accessibilityIdentifier
meu inspect ui exists --target submitButton --session <sessionId>
```

返回 `ok: true` 且 `result: true` 表示找到了控件。`ok: true` 且 `result: false` 表示检查已完成，可以核对当前页面和控件标识。验证完成后可在 [MCP 中复用会话](../mcp/shared-session.md)，或通过 [CLI 关闭会话](../cli/session/close.md)。
