---
name: meu-integrate
description: Integrate Mobile Easy Use into an Android APK or iOS .app with the CLI, check a package, verify the installed runtime, or prepare iOS Runner signing. Offer source integration when packaging is blocked.
---

# Integrate Mobile Easy Use

Use the CLI first. Keep the app project unchanged unless the user requests [source integration](#source-integration) or accepts that fallback. For Runner signing alone, go to [Runner signing](ios/references/signing.md). For an installed app that only needs verification, go to [Verify the installed app](#verify-the-installed-app).

## Integrate the app

Use the requested build. For Android, use a standalone APK. For iOS, use the Xcode `.app` built for the selected device or simulator. If only a project is available, locate its build output or build the selected target using its existing workflow. Prefer a development build for debugging. If no suitable build can be produced, offer [source integration](#source-integration).

Use Node.js 20 or later. If `meu` is missing, install it with `npm install -g @agent-easy-use/mobile-easy-use`.

Run the command for the selected package. MEU prepares missing artifacts automatically.

```sh
meu integrate app.apk
meu integrate MyApp.app
```

- Android needs a JDK, Android SDK Build Tools 35+ and an SDK Platform. By default the signer must match `~/.android/debug.keystore`. For a supplied configuration use `--signing-config <file>`. Keep credentials out of commands and logs.
- iOS needs macOS and Xcode. Simulator builds use ad hoc signing. Device builds use the original Keychain identity and embedded profile by default. Use `--identity <name-or-SHA1>` or `--profile <path>` only for device builds.
- Use `--output <path>` to override the sibling `*-meu.apk` or `*-meu.app` destination. Success replaces an existing output.
- Use `--no-sign` only for external signing. On iOS, keep the original `.app` available for entitlement extraction. The signer must sign both new dylibs before the main app and preserve the main app's original entitlements.

Read `output` and `signed` from the JSON response. Verify the generated package using the returned path.

```sh
meu integrate "<output>" --check
```

Require `{"integrated":true}` before reporting success. For a packaging-only request or an unsigned output, report the path and signing status and stop. Otherwise [verify the installed app](#verify-the-installed-app).

- If integration reports that the package already contains MEU, check the original package and reuse it only if the check succeeds.
- For `INCOMPLETE_INTEGRATION`, report the missing files and use a clean build before retrying.
- For a check-only request, run only `meu integrate "<input>" --check` and report the result.

## Source integration

If packaging remains blocked after addressing recoverable issues, explain why and offer the relevant source workflow. **Ask before editing project files** unless the user already requested source integration. If source is unavailable, identify the project or clean build needed.

Run only the selected platform command. Use the returned paths and `releaseVersion` directly in the linked guide.

- Android — `meu integrate --prepare android` returns `repositoryPath` for [Gradle](android/integration.md).
- iOS — `meu integrate --prepare ios` returns `integrationPath` and `runnerPath` for [Xcode or CocoaPods](ios/integration.md).

Scope changes to the requested build. Verify the resulting app directly without repackaging it.

## Verify the installed app

Install the signed result if needed. For an iOS .app use `xcrun simctl install <udid> <output.app>` on a simulator or `xcrun devicectl device install app --device <udid> <output.app>` on a device. Use the final application ID or bundle ID. See `meu help device` for device discovery. Omit `--device` for a single available target. For a physical iOS device, see [Runner setup and repair](ios/references/signing.md) if needed.

```sh
meu session connect --platform <android|ios> --app <app-id> --device <serial-or-UDID>
meu exec 'export default function () { return runtimeStatus(); }' --session <sessionId>
```

Use the returned `sessionId`. Require exit code 0 and `result.available: true`. Confirm `result.platform` and `result.appId`. Close with `meu session close --session <sessionId>` even after a failed exec if connect returned `reused: false`. Leave reused sessions open.

Report the output or changed source files, signing status, actual connect command and runtime result. If verification is blocked, report the last verified step. Device access, Runner signing and runtime errors alone do not justify editing the app project.
