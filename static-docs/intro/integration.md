# Integrate MEU into your app

Use the [MEU CLI](../index.md#quick-start) to add MEU to a compiled app without changing the project. The CLI downloads missing artifacts automatically and leaves the original build intact.

## 1. Integrate the app {#integrate}

### Android

Use a standalone APK. Install a JDK and Android SDK Build Tools 35 or later. MEU copies the precompiled DEX from its AAR.

```sh
meu integrate app.apk
```

MEU signs with `~/.android/debug.keystore` by default. Use the original key for in-place updates. For another key, add `--signing-config ./keystore.properties`. The UTF-8 file must define `storeFile`, `storePassword`, `keyAlias` and `keyPassword`. Relative paths resolve from the file's directory. Keep this file out of version control.

### iOS

On macOS with Xcode, use the `.app` built for your simulator or device.

```sh
meu integrate MyApp.app
```

Simulator builds use ad hoc signing. For a physical device, provide a signed app. MEU reuses the original signing identity in Keychain and the embedded provisioning profile. To change either, use `--identity <name-or-SHA1>` or `--profile <path>`.

### Output and signing

Read `output` and `signed` from the command result. MEU writes `app-meu.apk` or `MyApp-meu.app` alongside the original and replaces any previous output on success. Use `--output <path>` to change the destination.

If another system signs your app, add `--no-sign` and complete signing before installation. On iOS, sign both new dylibs and `PlugIns/MEUTestHost.xctest` first, then sign the app with the entitlements from the original `.app`.

## 2. Check the integration {#check}

Check the output for your platform. If MEU was already present, check the original build instead.

```sh
meu integrate app-meu.apk --check
meu integrate MyApp-meu.app --check
```

`{"integrated":true}` means all expected MEU files are present. [Install and connect](#install) to verify the app.

- If `integrated` is `false`, check that you selected the output file.
- For `INCOMPLETE_INTEGRATION`, run `meu integrate` on the original build without MEU. For source integration, [prepare the artifacts again and rebuild](#source).

## 3. Install and connect {#install}

[Prepare the device](./device.md) and install the signed output. For a custom output or source build, substitute its actual path in the install command. Replace `com.example.demo` with the final application ID or bundle ID. MEU selects the only available device on the platform. If several are available, add `--device <serial-or-UDID>` to `meu session connect`.

### Android

```sh
adb install -r app-meu.apk
meu session connect --platform android --app com.example.demo
```

With multiple Android devices, use `adb -s <serial> install -r app-meu.apk`.

### iOS {#install-ios}

MEU starts the app on the first connection and restarts it if it’s already running. Later connections reuse the running app when possible.

#### iOS Simulator

With a single simulator running, install on `booted`. If several are running, replace `booted` with the simulator UDID.

```sh
xcrun simctl install booted MyApp-meu.app
meu session connect --platform ios --app com.example.demo
```

#### iPhone or iPad {#ios-device}

Use development signing and make sure Xcode can debug the app on your device.

Replace `YOUR_UDID` with the [device UDID](./device.md).

```sh
xcrun devicectl device install app --device "YOUR_UDID" MyApp-meu.app
meu session connect --platform ios --app com.example.demo
```

### Connection result {#verify}

Verification is complete when `meu session connect` returns a `sessionId`. For a new session, MEU checks runtime availability, platform and app ID. If `reused` is `true`, MEU returns the existing session without repeating those checks.

Continue with the CLI or [reuse the session in MCP](../mcp/shared-session.md). If you opened a new session only for verification, [close it](../cli/session/close.md) when done.

## Source integration {#source}

If you cannot integrate the compiled app or want MEU included in every build of a selected variant, use [Android with Gradle](./integration-android.md) or [iOS with Xcode or CocoaPods](./integration-ios.md). Skip this step if the CLI already integrated your app.
