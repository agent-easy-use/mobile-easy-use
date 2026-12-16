# Android and iOS integration

After installing `meu`, add the runtime to your app and install that build on the device. Android uses a Gradle AAR dependency. iOS embeds libraries in an Xcode build phase. Connect with the CLI or MCP.

In your app project, ask your agent to use `meu-integrate` for the app module’s debug variant or the MyApp target’s InternalDebug configuration. For manual setup, follow the platform instructions below.

## Android AAR setup for debug builds

**1. Get the local Maven repository.** Run this from the MEU repository root.

```sh
node skills/meu-integrate/scripts/ensure-artifacts.mjs android
```

The script downloads and verifies release artifacts. Save `releaseVersion` and `repositoryPath`. For a pinned version, append `--version <pinnedVersion>`.

**2. Add the repository and dependency.** In your app’s `settings.gradle.kts`, add the local repository to `dependencyResolutionManagement.repositories` using Kotlin DSL.

```kotlin
val meuHome = System.getenv("MEU_HOME") ?: "${System.getProperty("user.home")}/.meu"

dependencyResolutionManagement {
    repositories {
        // Keep existing repositories
        maven { url = uri("$meuHome/android/maven") }
    }
}
```

Add `mobileEasyUseRelease=<releaseVersion>` to the project’s `gradle.properties` using the version from the script. Update the app module’s `build.gradle.kts` as follows.

```kotlin
val mobileEasyUseRelease: String by project

dependencies {
    debugImplementation("com.agenteasyuse:mobile-easy-use:$mobileEasyUseRelease")
}
```

For a specific variant such as `internalDebug`, use `add("internalDebugImplementation", …)`. The AAR initialization provider starts the runtime before `Application.onCreate()`.

**3. Install and connect.** Run the variant’s install task (e.g. `./gradlew :app:installDebug`) from your app project root. Check that the merged debug APK manifest includes the integration library’s Instrumentation. Verify access with `adb devices`, then forward local port 18484 to app port 8484. Use the same device ID in both commands and connect to the forwarded address.

```sh
adb -s <deviceId> forward --no-rebind tcp:18484 tcp:8484
meu session connect --platform android --device <deviceId> \
  --app <applicationId> --endpoint 127.0.0.1:18484
```

For a stopped app, MEU starts Instrumentation and opens the launch Activity. For a running app, it reuses or enables Instrumentation in the main process and preserves the current screen.

## Embed the iOS runtime in your app target

**1. Prepare artifacts.** Run this from the MEU repository root.

```sh
node skills/meu-integrate/scripts/ensure-artifacts.mjs ios
```

Save `releaseVersion`, `integrationPath`, and `runnerPath`. Use integrationPath for the app build and the Runner for XCTest input. Build, sign, and install with Xcode on macOS.

**2. Configure the Xcode build phase.** Add `MEU_HOME = $(HOME)/.meu` (or your cache path) and `MEU_VERSION = <releaseVersion>` to the target’s Build Settings. Add a Run Script phase after Compile Sources. Replace `Debug` with your internal configuration name.

```sh
"${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh" \
  --configuration "Debug"
```

Add these Input Files, one per line.

```text
${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUse.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUseRuntime.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/MobileEasyUseRuntime.config
```

Set the following Output Files.

```text
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUse.dylib
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUseRuntime.dylib
${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/MobileEasyUseRuntime.config
```

The script selects simulator or device binaries, copies both libraries to Frameworks, and signs them. CocoaPods projects can add the same phase with `script_phase` in the Podfile and run `pod install`. See the [CocoaPods example](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/meu-integrate/ios/integration.md#cocoapods).

**3. Install and connect.** Install the app with the configured scheme and build configuration. Choose the connection method for your device.

| Target | Device ID | Port setup |
| --- | --- | --- |
| Running simulator | Simulator UDID | Connect directly to local port 8484 |
| USB device | Use the CoreDevice ID for connect and hardware UDID for iproxy | Forward adjacent local ports to the app and XCTest Runner |

For a simulator, run the following command.

```sh
meu session connect --platform ios --device <simulatorUDID> \
  --app <bundle-id> --endpoint 127.0.0.1:8484
```

For USB devices, prepare a development signing identity and provisioning profile covering the device to install the separate XCTest Runner. Keep forwarding active in one terminal and connect from another. See [Runner signing](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/meu-integrate/ios/references/signing.md#setup).

```sh
iproxy -u <hardwareUDID> 28484:8484 28485:8485
```

```sh
meu session connect --platform ios --device <CoreDevice-ID> \
  --app <bundle-id> --endpoint 127.0.0.1:28484
```

## Verify the integration

After `connect` succeeds, get `result.sessionId`. Run a read-only check to confirm that scripts execute inside the target app.

```sh
meu exec 'export default function () { return runtimeStatus(); }' --session <sessionId>
```

Verify `ok: true`, check that `platform`, `appId`, and `releaseVersion` in `result` match the target build, and confirm `available` is `true`. Then [reuse the session in MCP](../mcp/shared-session.md) or [close it with the CLI](../cli/session/close.md).
