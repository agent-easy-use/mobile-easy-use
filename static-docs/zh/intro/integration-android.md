# Android 源码集成

如果无法[直接集成构建产物](./integration.md)，可以在项目中接入 MEU。选择 App 模块和需要调试的构建变体。只将 MEU 依赖加入该变体，避免引入生产构建。

## 1. 准备本地 Maven 仓库

```sh
meu integrate --prepare android
```

CLI 会自动准备兼容版本。构建时使用与 CLI 相同的 `MEU_HOME`，默认为 `~/.meu`。

记下命令返回的 `releaseVersion` 和 `repositoryPath`。

## 2. 添加仓库和依赖

以下以 Kotlin DSL 为例。在应用工程的 `settings.gradle.kts` 中，把本地仓库加入已有的 `dependencyResolutionManagement.repositories`。

```kotlin
val meuHome = System.getenv("MEU_HOME") ?: "${System.getProperty("user.home")}/.meu"

dependencyResolutionManagement {
    repositories {
        // 保留项目已有的仓库
        maven { url = uri("$meuHome/android/maven") }
    }
}
```

在工程的 `gradle.properties` 中添加 `mobileEasyUseRelease=<releaseVersion>`，替换成命令实际返回的版本。然后在 App 模块的 `build.gradle.kts` 中加入：

```kotlin
val mobileEasyUseRelease: String by project

dependencies {
    debugImplementation("com.agenteasyuse:mobile-easy-use:$mobileEasyUseRelease")
}
```

如果只接入某个 flavor，例如 `internalDebug`，使用对应配置 `add("internalDebugImplementation", …)`。AAR 中的初始化 Provider 会在 `Application.onCreate()` 前启动运行时。

## 3. 构建并检查

运行对应变体的构建任务，例如 `./gradlew :app:assembleDebug`。检查合并后的清单，确认 `android.app.Instrumentation` 指向最终的应用 ID。自动初始化时还应包含 `MobileEasyUseInitProvider`。

```sh
meu integrate app.apk --check
```

检查通过后，[安装并连接](./integration.md#install)这个构建产物，无需再次集成。
