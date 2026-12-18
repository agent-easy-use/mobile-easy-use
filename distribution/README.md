# Distribution compatibility

`compatibility.json` is the public catalog consumed by MCP and integration skills. It describes published, validated combinations only. npm carries Host code, SDK bundles and declarations; the integration Release carries native App libraries and the iOS Runner distribution.

- A Release entry uses an inclusive MCP version range. Expand it only after compatibility validation, not automatically after every npm publication.
- Native ABI changes require a new integration version. Do not overwrite old Release assets or reuse an old version for different native capabilities.
- Retain old entries for existing installations. A new incompatible SDK must not extend an old Runtime's supported range.
- Keep integration/VERSION, GitHub tag and artifact filenames aligned. Package and integration versions are independent, though 0.2.0 intentionally aligns both.
- Publish and verify all artifacts before exposing their combination in compatibility.json.

## Published release 1.0.0

Integration 1.0.0 supports npm 1.0.0 through 1.2.0 for both the CLI and MCP. The Android Maven repository, iOS integration and iOS Runner archives have been published and verified against the release checksums. The installation skills read this catalog from `master` to select the default for a new installation. [npm package](https://www.npmjs.com/package/@agent-easy-use/mobile-easy-use/v/1.2.0) · [GitHub Release and checksums](https://github.com/agent-easy-use/mobile-easy-use/releases/tag/v1.0.0)

When upgrading to npm 1.2.0, remove `--port` and `--endpoint` from CLI commands and `endpoint` from MCP connection arguments. Use a hardware UDID for physical iOS devices. CLI scripts should read command-specific results directly and check the process exit code. See the [CLI guide](../static-docs/cli/index.md) for examples.

When upgrading to npm 1.1.0, await drive actions directly and catch failures. Read watch snapshots from `data` and check the optional `error` for partial results. Records retain timestamps and thread information. Method and source records no longer include `callId` or `hitId`. See the [SDK guide](../sdk/javascript.md) for examples.

Rebuild Android debug apps with the 1.0.0 AAR to include the Instrumentation declaration. The iOS app uses Frida Gadget 17.20.0 on physical devices and 17.9.11 on the simulator. The Host expects iOS Runner 1.0.0.

During the npm 1.0.0 release validation, two simulator E2E cases failed. On Android API 36, a class-path button click reported success while the label still showed its original value. On iOS 27, a Swift early return produced an unexpected integer in the native caller. All 143 host and integration checks passed. Each simulator run stopped at its first failing suite.

## Release sequence

1. Update package.json/package-lock.json and integration/VERSION. Build SDK bundles via npm run build; npm prepack also rebuilds them.
2. Build Android with integration/android/gradlew :mobile-easy-use:publishReleasePublicationToLocalRepository from integration/android. Build iOS with bash integration/ios/Scripts/build-mobile-easy-use.sh from the repository root.
3. Package the Maven subtree for the new version only, iOS integration files, and the iOS Runner source/runtime dependencies. Asset layouts must match the platform ensure-artifacts.mjs consumers. Include SHA256SUMS.
4. Run Host/integration tests and simulator E2E against Apps rebuilt with the candidate integration. Check actual callback results, not only successful installation. Build success does not establish runtime compatibility.
5. Publish the npm package and GitHub Release v1.0.0 with these assets:
   - mobile-easy-use-android-maven-1.0.0.tar.gz
   - mobile-easy-use-ios-integration-1.0.0.tar.gz
   - mobile-easy-use-ios-runner-1.0.0.tar.gz
   - SHA256SUMS
6. Verify downloadable assets/checksums and npm availability. Commit the catalog update to the public master branch only after the combination is available.

Keep the catalog at its previous published state if any publication or validation step fails. The catalog being unavailable currently allows connection with a warning; it is not a substitute for native capability validation.
