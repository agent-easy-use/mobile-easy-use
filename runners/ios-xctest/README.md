# MEUStandaloneRunner

This standalone XCTest runner performs touch and text input for MEU. The target app
resolves UI elements to screen coordinates. The server sends those coordinates to
the runner, so the app needs no XCTest dependency.

## Runtime

The runner loads its own signed Frida Gadget from `Binaries/` and listens on port 8485.
Keep the version pinned in [FRIDA_VERSION](FRIDA_VERSION) (currently 17.9.11).
Substituting the app's runtime can stall startup at an unhandled `brk 1337` trap.
The runner loads the dylib directly, without LLDB.

## Manual build

From the repository root, build the JavaScript driver and the simulator runner:

```bash
npm run build:ios-runner
cd runners/ios-xctest
xcodebuild build-for-testing \
  -project MEUStandaloneRunner.xcodeproj \
  -scheme MEUStandaloneRunner \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath .derived-data
```

Find the runner app and `.xctestrun` file under `.derived-data/Build/Products/`.
For a physical device, use `-destination 'platform=iOS,id=<UDID>'` and add
`DEVELOPMENT_TEAM=<TEAM_ID> PRODUCT_BUNDLE_IDENTIFIER=<RUNNER_BUNDLE_ID> -allowProvisioningUpdates`.

## Related docs

- [Session lifecycle](../../src/server/README.md)
- [Device signing](../../skills/meu-integrate/ios/references/signing.md)
- [Input events](../../sdk/runners/ios-input/README.md)
