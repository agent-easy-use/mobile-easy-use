# Android and iOS integration

On iOS, use the Xcode `.app` build directly for either a device or a simulator. MEU reads the main executable’s Mach-O platform and selects the matching libraries. Simulator builds use ad hoc signing. Device builds require a signed app and default to its original signing identity.

```sh
meu integrate MyApp.app
meu integrate MyApp-meu.app --check
```

For a signed device IPA, use `meu integrate MyApp.ipa`. For Android, use `meu integrate app.apk` with a standalone APK. MEU writes the result alongside the original in the same format. Install the signed output before connecting.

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

**3. Install and connect.** Run the variant’s install task (e.g. `./gradlew :app:installDebug`) from your app project root. Check that the merged debug APK manifest includes the integration library’s Instrumentation. Verify access with `adb devices`.

```sh
meu session connect --platform android --device <deviceId> \
  --app <applicationId>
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

**3. Install and connect.** Install the app with the configured scheme. For physical devices, prepare a development identity and provisioning profile for the XCTest Runner. [Runner signing](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/meu-integrate/ios/references/signing.md#setup).

Follow [Prepare a device](./device.md) to check the simulator or physical device. Add `--device <udid>` if several are available.

```sh
meu session connect --platform ios --app <bundle-id>
```

## Verify the integration

After `connect` succeeds, get `sessionId`. Run a read-only check to confirm that scripts execute inside the target app.

```sh
meu exec 'export default function () { return runtimeStatus(); }' --session <sessionId>
```

After a successful exit, check that `platform`, `appId`, and `releaseVersion` in `result` match the target build, and confirm `available` is `true`. Then [reuse the session in MCP](../mcp/shared-session.md) or [close it with the CLI](../cli/session/close.md).
