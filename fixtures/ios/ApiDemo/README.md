# iOS ApiDemo

ApiDemo is a UIKit app for testing the MEU iOS SDK. In `ProbeDebug`, the
[Podfile](Podfile) embeds the MEU bridge, runtime, and configuration after
compilation. The app does not link either dylib.

## Build and install

From the repository root, prepare the workspace with CocoaPods. Run
`ruby generate-project.rb` before `pod install` only when regenerating the
Xcode project from the source tree. The script replaces `ApiDemo.xcodeproj`.

```bash
cd fixtures/ios/ApiDemo
pod install
```

### Simulator

Set `UDID` to a booted simulator ID from `xcrun simctl list devices booted`.

```bash
xcodebuild -workspace ApiDemo.xcworkspace -scheme ApiDemo -configuration ProbeDebug \
  -destination "platform=iOS Simulator,id=$UDID" -derivedDataPath .derived-data build
xcrun simctl install "$UDID" .derived-data/Build/Products/ProbeDebug-iphonesimulator/ApiDemo.app
```

### Physical device

Set `UDID` to the device UDID and `TEAM_ID` to your Apple development team ID.
LLDB requires a development signature with `get-task-allow` enabled.

```bash
xcodebuild -workspace ApiDemo.xcworkspace -scheme ApiDemo -configuration ProbeDebug \
  -destination "platform=iOS,id=$UDID" -derivedDataPath .derived-data-device \
  DEVELOPMENT_TEAM="$TEAM_ID" -allowProvisioningUpdates build
xcrun devicectl device install app --device "$UDID" \
  .derived-data-device/Build/Products/ProbeDebug-iphoneos/ApiDemo.app
```

## Release verification

```bash
xcodebuild -workspace ApiDemo.xcworkspace -scheme ApiDemo -configuration Release \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath .derived-data-release \
  CODE_SIGNING_ALLOWED=NO clean build
```

Check `.derived-data-release/Build/Products/Release-iphonesimulator/ApiDemo.app`.
It must contain no `MobileEasyUse.dylib`, `MobileEasyUseRuntime.dylib`, or
`MobileEasyUseRuntime.config`, and no `mobile_easy_use_*`, `MEUInput`, or `MEUUIQuery` symbols.

## Tests

See the [E2E guide](../../../test/e2e/README.md) for running [SDK tests](tests/)
and the [presets guide](probe/README.md) for the separate smoke check.
