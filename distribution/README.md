# Distribution compatibility

`compatibility.json` is the public catalog consumed by MCP and integration skills. It describes published, validated combinations only. npm carries Host code, SDK bundles and declarations; the integration Release carries native App libraries and the iOS Runner distribution.

- A Release entry uses an inclusive MCP version range. Expand it only after compatibility validation, not automatically after every npm publication.
- Native ABI changes require a new integration version. Do not overwrite old Release assets or reuse an old version for different native capabilities.
- Retain old entries for existing installations. A new incompatible SDK must not extend an old Runtime's supported range.
- Keep integration/VERSION, GitHub tag and artifact filenames aligned. Package and integration versions are independent, though 0.2.0 intentionally aligns both.
- Publish and verify all artifacts before exposing their combination in compatibility.json.

## Preparing 0.3.0

Release 0.3.0 pairs integration 0.3.0 with npm 0.3.0. Preserve existing catalog entries; add this combination only after both publications and downloadable assets have been verified.

This release adds iOS NSLogv capture, covering Swift NSLog and direct NSLogv calls alongside C NSLog. Filtering remains native and unrelated logs do not enter JavaScript. The new native capture export requires updating the App integration and rebuilding the App; upgrading npm alone is insufficient. The Host also clears stale XCTest run specifications before rebuilding a Runner after an Xcode upgrade.

The Loader is unchanged. Validation uses Xcode 27 and the iOS 27 simulator. The iOS 26.0.1 simulator's dyld snapshot failure on the current macOS host remains under investigation; this release does not claim to fix it. Physical-device log capture has not been validated.

## Release sequence

1. Update package.json/package-lock.json and integration/VERSION. Build SDK bundles via npm run build; npm prepack also rebuilds them.
2. Build Android with integration/android/gradlew :mobile-easy-use:publishReleasePublicationToLocalRepository from integration/android. Build iOS with bash integration/ios/Scripts/build-mobile-easy-use.sh from the repository root.
3. Package the Maven subtree for the new version only, iOS integration files, and the iOS Runner source/runtime dependencies. Asset layouts must match the platform ensure-artifacts.mjs consumers. Include SHA256SUMS.
4. Run Host/integration tests and simulator E2E against Apps rebuilt with the candidate integration. Check actual callback results, not only successful installation. Build success does not establish runtime compatibility.
5. Publish the npm package and GitHub Release v0.3.0 with these assets:
   - mobile-easy-use-android-maven-0.3.0.tar.gz
   - mobile-easy-use-ios-integration-0.3.0.tar.gz
   - mobile-easy-use-ios-runner-0.3.0.tar.gz
   - SHA256SUMS
6. Verify downloadable assets/checksums and npm availability. Commit the catalog update to the public master branch only after the combination is available.

Keep the catalog at its previous published state if any publication or validation step fails. The catalog being unavailable currently allows connection with a warning; it is not a substitute for native capability validation.
