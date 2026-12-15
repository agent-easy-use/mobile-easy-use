# Distribution compatibility

`compatibility.json` is the public catalog consumed by MCP and integration skills. It describes published, validated combinations only. npm carries Host code, SDK bundles and declarations; the integration Release carries native App libraries and the iOS Runner distribution.

- A Release entry uses an inclusive MCP version range. Expand it only after compatibility validation, not automatically after every npm publication.
- Native ABI changes require a new integration version. Do not overwrite old Release assets or reuse an old version for different native capabilities.
- Retain old entries for existing installations. A new incompatible SDK must not extend an old Runtime's supported range.
- Keep integration/VERSION, GitHub tag and artifact filenames aligned. Package and integration versions are independent, though 0.2.0 intentionally aligns both.
- Publish and verify all artifacts before exposing their combination in compatibility.json.

## Preparing 1.0.0

This release pairs npm 1.0.0 with integration 1.0.0. The CLI and MCP share a Host; rebuild Android debug Apps against the new AAR to include the Instrumentation declaration. The iOS App runtime uses Frida Gadget 17.20.0 on physical devices and 17.9.11 on the simulator. Distribute the XCTest Runner separately and keep its installation directory aligned with the version requested by the Host.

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
