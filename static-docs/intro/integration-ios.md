# iOS source integration

If you cannot [integrate a compiled app](./integration.md), add MEU to your project at build time. On macOS, select the app target and internal build configuration. Add the embed phase once using either Xcode or CocoaPods. Keep MEU out of production builds.

## 1. Prepare the iOS artifacts

```sh
meu integrate --prepare ios
```

The CLI prepares a compatible release. Build with the same `MEU_HOME` as the CLI (default `~/.meu`).

Use the returned `releaseVersion` as `MEU_VERSION`. The `integrationPath` directory contains the build script, libraries and prebuilt XCTest bundle.

## 2. Configure the Xcode build phase

Add `MEU_HOME = $(HOME)/.meu` (or your cache path) and `MEU_VERSION = <releaseVersion>` to the target’s Build Settings.

If you use CocoaPods, follow the [Podfile example](https://github.com/agent-easy-use/mobile-easy-use/blob/master/skills/meu-integrate/ios/integration.md#cocoapods) and run `pod install`, then skip to step 3.

Add a Run Script phase after Compile Sources. Replace `Debug` with your internal configuration name.

```sh
"${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh" \
  --configuration "Debug"
```

Add these Input Files, one per line.

```text
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MEUTestHost.xctest
${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUse.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUseRuntime.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/MobileEasyUseRuntime.config
```

Set the following Output Files.

```text
${TARGET_BUILD_DIR}/${WRAPPER_NAME}/PlugIns/MEUTestHost.xctest
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUse.dylib
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUseRuntime.dylib
${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/MobileEasyUseRuntime.config
```

The script embeds the MEU files for the selected platform and signs them when code signing is enabled.

## 3. Build and check the app

Build the selected scheme and configuration. For debugging on a physical device, use development signing with `get-task-allow = true`.

```sh
meu integrate MyApp.app --check
```

Once the check passes, [install and connect](./integration.md#install) using this build. Skip the packaging step.
