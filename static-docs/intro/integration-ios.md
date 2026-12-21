# iOS source integration

If you cannot [integrate a compiled app](./integration.md), add MEU to your project at build time. On macOS, select the app target and internal build configuration. Add the embed phase once using either Xcode or CocoaPods. Keep MEU out of production builds.

## 1. Prepare the iOS artifacts

```sh
meu integrate --prepare ios
```

The CLI prepares a compatible release. Build with the same `MEU_HOME` as the CLI (default `~/.meu`).

Use the returned `releaseVersion` as `MEU_VERSION`. The scripts and libraries for your app are in `integrationPath`. Keep `runnerPath` for XCTest Runner setup on a physical device.

## 2. Configure the Xcode build phase

Add `MEU_HOME = $(HOME)/.meu` (or your cache path) and `MEU_VERSION = <releaseVersion>` to the target’s Build Settings. Add a Run Script phase after Compile Sources. Replace `Debug` with your internal configuration name.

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

## 3. Build and check the app

Build the selected scheme and configuration. For debugging on a physical device, use development signing with `get-task-allow = true`.

```sh
meu integrate MyApp.app --check
```

Once the check passes, [install and connect](./integration.md#install) using this build. Skip the packaging step.
