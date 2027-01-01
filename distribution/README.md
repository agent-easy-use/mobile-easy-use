# Distribution compatibility

The npm package includes a snapshot of `distribution/compatibility.json`. Both package integration and `meu integrate --prepare <android|ios>` select the newest Release whose inclusive npm range contains the package version. The CLI verifies downloaded archives against the bundled SHA256 values. The iOS Release supplies the embed script, both libraries and a prebuilt MEUTestHost.xctest for each platform. Run integration again on a clean app when upgrading from the standalone Runner.

- A Release entry uses an inclusive MCP version range. Expand it only after compatibility validation, not automatically after every npm publication.
- Native ABI changes require a new integration version. Do not overwrite old Release assets or reuse an old version for different native capabilities.
- Retain old entries for existing installations. A new incompatible SDK must not extend an old Runtime's supported range.
- Starting with npm 1.7.0, Git tags follow the npm package version (`v1.7.0`). Keep historical tags and their assets intact.
- Keep native archive filenames and catalog keys aligned with `integration/VERSION`. Each new native entry records the npm tag hosting its assets in `githubTag`. Keep this value fixed when extending the npm range. Entries without it use their historical `v<integration-version>` tag.
- Publish and verify all artifacts before exposing their combination in compatibility.json.

## npm 1.7.0 and integration 1.2.0

Upgrade the CLI and MCP together. Protocol 4 clients report `INCOMPATIBLE_SERVER` with a protocol 3 server. Finish active work before running `meu server restart`, which closes all sessions. Restart MCP clients and reconnect the app. Existing integration 1.2.0 installations can stay in place.

- On physical iOS devices, the loader disables parallel module loading for its temporary LLDB process to work around [LLVM #234132](https://github.com/llvm/llvm-project/pull/234132).
- Tree returns a lightweight hierarchy. Add `--space target` to compare positions within a container. Pass `meuId::12` to inspect the same view across queries in one session. CLI and MCP trees omit native handles.
- Use `layout(target)` for dimensions, insets and sizing rules. Read `width` and `height` directly. Migrate `layoutInParent`, `layoutInWindow`, `layoutInScreen` and CLI layout space queries to Tree with the corresponding space and depth 0.
- Use `meu inspect ui style` to investigate visibility, text and images. Screenshots include `screenX`, `screenY`, `width` and `height` by default. Remove `detailed` options. With `--in-window`, the target is highlighted and `highlight` is true.
- For source inspection and overrides, migrate CLI `--condition` and MCP `condition` to `--condition-js` and `condition-js`. Return a boolean synchronously. On iOS, use matching debug symbols and JavaScript callbacks for computed captures and overrides. Source-level early return is Android-only.

## npm 1.6.0 and integration 1.2.0

Upgrade CLI and MCP together. Protocol 3 clients reject older servers with `INCOMPATIBLE_SERVER`. Finish active work before running `meu server restart` because it closes all sessions. Restart any running MCP clients and reconnect the app. Apps already using integration 1.2.0 can keep it.

- Use `fileName` and `lineNumber` for source stack frames. Handle missing UI targets with `ELEMENT_NOT_FOUND`.
- In Android and iOS declarations, replace the `InputTarget` suffix with `ScreenTarget` and `InspectUiTarget` with `ViewTarget`.
- Tree nodes expose temporary `meuId` values. Android also accepts system IDs such as `android.R.id.content` and supports multilingual input.
- Android rejects blank, comment-only and out-of-range source lines during registration. `meu test` keeps reused sessions open.

## Integration 1.1.0 and npm 1.4.0

The Android AAR includes a precompiled `classes.dex` for APK integration and `classes.jar` for Gradle. The CLI needs Build Tools 35+ and a JDK for signing. It defaults to the local debug key without comparing the input signer. Use the original key for in-place updates.

iOS integration preserves the main app’s entitlements and delegates signing to `codesign`. For external signing on either platform, pass `--no-sign`. Verify installability and runtime access on the target device.

## Published release 1.0.0

Integration 1.0.0 supports npm 1.0.0 through 1.3.0 for both the CLI and MCP. The Android Maven repository, iOS integration and iOS Runner archives have been published and verified against the release checksums. [npm package](https://www.npmjs.com/package/@agent-easy-use/mobile-easy-use/v/1.3.0) · [GitHub Release and checksums](https://github.com/agent-easy-use/mobile-easy-use/releases/tag/v1.0.0)

With npm 1.3.0, use `meu integrate app.apk` or `meu integrate MyApp.app` to integrate a compiled app. Check the output with `--check`. For source integration, use `meu integrate --prepare android` or `meu integrate --prepare ios`. The CLI downloads missing artifacts and verifies their checksums. See the [integration guide](../static-docs/intro/integration.md).

The MCP `help` tool was removed in 1.3.0. Update agents that called it to run `meu help device`, `meu help target` or `meu help js` on the host.

When upgrading to npm 1.2.0, remove `--port` and `--endpoint` from CLI commands and `endpoint` from MCP connection arguments. Use a hardware UDID for physical iOS devices. CLI scripts should read command-specific results directly and check the process exit code. See the [CLI guide](../static-docs/cli/index.md) for examples.

When upgrading to npm 1.1.0, await drive actions directly and catch failures. Read watch snapshots from `data` and check the optional `error` for partial results. Records retain timestamps and thread information. Method and source records no longer include `callId` or `hitId`. See the [SDK guide](../sdk/javascript.md) for examples.

Rebuild Android debug apps with the 1.0.0 AAR to include the Instrumentation declaration. The iOS app uses Frida Gadget 17.20.0 on physical devices and 17.9.11 on the simulator.

During the npm 1.0.0 release validation, two simulator E2E cases failed. On Android API 36, a class-path button click reported success while the label still showed its original value. On iOS 27, a Swift early return produced an unexpected integer in the native caller. All 143 host and integration checks passed. Each simulator run stopped at its first failing suite.

## Release sequence

### New native Release

1. Update `integration/VERSION`. Build Android with `./gradlew :mobile-easy-use:publishReleasePublicationToLocalRepository` in `integration/android`. Build iOS with `bash integration/ios/Scripts/build-mobile-easy-use.sh` from the repository root.
   Confirm the release AAR contains both `classes.jar` for Gradle and a single root `classes.dex` for APK integration.
2. Package only the new Maven version subtree and the iOS integration bundle. Use `mobile-easy-use-android-maven-<version>.tar.gz` and `mobile-easy-use-ios-integration-<version>.tar.gz`. Check their layouts against `src/cli/integrate/artifacts.js`.
3. Validate the candidate builds and npm range. Add the Release entry locally and run `npm run release:checksums -- <archive-directory>`. This writes `SHA256SUMS` beside the archives and fills in the entry's `sha256` values. It refuses to replace a recorded digest with a different one.
4. Publish both archives and `SHA256SUMS` under the npm tag recorded in `githubTag` for the validated commit. Verify the downloads before updating the public catalog. Update `latestReleaseVersion` when promoting the new Release.

### npm package

1. Update the npm version and lockfile. For a CLI-only release, keep the native version unchanged and extend the relevant compatibility range locally after validation.
2. Run tests and simulator E2E against the selected builds. Check actual callback results and test both platforms with an empty `MEU_HOME`.
3. Run `npm pack`. The prepack hook verifies that a compatible Release and the required checksums exist before rebuilding the SDK. Confirm the tarball includes the catalog. Once published, a package uses its own snapshot even when the public catalog changes.
4. Publish the validated tarball and verify the registry version and integrity. For a package reusing existing native assets, tag the exact candidate commit with `v<package.json version>` and push that tag. A package with new native assets already has this tag from the native release step.
5. Merge the validated catalog update. Leave the public catalog unchanged if any validation or publication step fails.
