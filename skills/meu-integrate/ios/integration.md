# iOS integration

On macOS, identify the app target, scheme and internal build configuration. Use the configuration requested by the user or the only debug configuration. If several match, confirm the intended one.

Set `MEU_VERSION` to the selected `releaseVersion` and `MEU_HOME` to `$(HOME)/.meu` (or the custom cache root used by `meu integrate --prepare ios`) on the app target. Add **one** embed phase for the selected configuration. Keep MEU libraries, configuration and object files out of production builds. Use the Xcode procedure for a project-managed phase or the CocoaPods procedure when the project manages app build phases in its Podfile. Update an existing MEU phase in place. The embed script selects device or simulator binaries, copies them and signs the dylibs using the app build settings.

## Xcode

Add an after-compile Run Script phase to the App target:

```bash
"${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh" \
  --configuration "<SelectedInternalConfiguration>"
```

Declare these inputs:

```text
${MEU_HOME}/ios/${MEU_VERSION}/integration/Scripts/embed-mobile-easy-use.sh
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUse.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/Binaries/${PLATFORM_NAME}/MobileEasyUseRuntime.dylib
${MEU_HOME}/ios/${MEU_VERSION}/integration/MobileEasyUseRuntime.config
```

Declare these outputs:

```text
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUse.dylib
${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUseRuntime.dylib
${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/MobileEasyUseRuntime.config
```

## CocoaPods

In the Podfile, reference the app target’s build settings:

```ruby
mobile_easy_use_ios = '${MEU_HOME}/ios/${MEU_VERSION}/integration'
```

Scope the script phase to the selected configuration:

```ruby
selected_internal_configuration = 'InternalDebug'

target 'MyApp' do
  script_phase(
    :name => '[MobileEasyUse] Embed Runtime',
    :script => %Q{"#{mobile_easy_use_ios}/Scripts/embed-mobile-easy-use.sh" --configuration "#{selected_internal_configuration}"},
    :input_files => [
      "#{mobile_easy_use_ios}/Scripts/embed-mobile-easy-use.sh",
      "#{mobile_easy_use_ios}/Binaries/${PLATFORM_NAME}/MobileEasyUse.dylib",
      "#{mobile_easy_use_ios}/Binaries/${PLATFORM_NAME}/MobileEasyUseRuntime.dylib",
      "#{mobile_easy_use_ios}/MobileEasyUseRuntime.config"
    ],
    :output_files => [
      '${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUse.dylib',
      '${TARGET_BUILD_DIR}/${FRAMEWORKS_FOLDER_PATH}/MobileEasyUseRuntime.dylib',
      '${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/MobileEasyUseRuntime.config'
    ],
    :execution_position => :after_compile
  )
end
```

Map a custom configuration to `:debug` in the Podfile `project` declaration when required, then run `pod install`. The generated phase reads `${MEU_HOME}/ios/${MEU_VERSION}/integration` at build time.

## Runner signing

Simulator builds can proceed directly to installation. For a physical device, the separate XCTest Runner needs development signing and a provisioning profile covering that device. Follow [Setup](references/signing.md#setup) for a new device or [Repair](references/signing.md#repair) after a signing failure. If the requested device is unavailable, report its signing verification as pending.

## Build

Build the selected scheme and configuration. For physical devices, use development signing with `get-task-allow = true`.

Run `meu integrate MyApp.app --check` on the Xcode build for either destination.

Continue with [runtime verification](../SKILL.md#verify-the-installed-app).

## Diagnose a loading failure

Check that both dylibs contain the target architecture. Inspect the App executable and any App-owned `*.debug.dylib` with `otool -L` and `nm`. The App should have no load-time MEU dependency or linked `mobile_easy_use_*`, `MEUInput` or `MEUUIQuery` symbols. Also check that `otool -L` on `MobileEasyUse.dylib` shows no dependency on `@loader_path/MobileEasyUseRuntime.dylib`.
