---
name: meu-integrate
description: Integrate Mobile Easy Use into an existing Android or iOS app’s debug build, verify the installed runtime with meu exec, or prepare physical iOS device Runner signing.
---

# Integrate Mobile Easy Use

## Select the target and Release

1. Identify the requested app target in the project. For Android, look for an application module in Gradle. For iOS, look for an app target in an Xcode project or workspace. If both exist, use the platform named in the request or ask which app to integrate. For an iOS Runner signing request, go directly to [Runner signing](ios/references/signing.md).
2. Check whether the app already pins a Runtime Release (the Android Maven dependency or the iOS `MEU_VERSION` setting). Use Node.js 20+. Resolve the helper relative to this SKILL.md when working in the app repository. From the skill directory, run:

   ```sh
   node scripts/ensure-artifacts.mjs <android|ios>
   ```

   Pass the selected platform. Append `--version <pinned-version>` when the app already specifies a Release. Otherwise omit the option to select the catalog’s latest recommended Release. The helper reuses complete local artifacts for that exact version or downloads and verifies them under `MEU_HOME` (default `~/.meu`).
3. Use the returned artifact paths and pin `releaseVersion` in the app’s build configuration. Follow only the selected platform guide: [Android Gradle integration](android/integration.md) or [iOS Xcode or CocoaPods integration](ios/integration.md). Keep the dependency or embed phase scoped to the requested debug build.

## Verify the installed app

Reuse a compatible `meu` CLI. For a global installation, `npm ls -g @agent-easy-use/mobile-easy-use --depth=0` shows the installed version. If it is missing or outside the helper’s `minimumMcpVersion`–`maximumMcpVersion` range, install the returned `maximumMcpVersion`:

```sh
npm install -g @agent-easy-use/mobile-easy-use@<maximumMcpVersion>
```

After installing the app and preparing the endpoint, substitute the device ID, installed app ID and endpoint from the platform guide. Run both commands, using `result.sessionId` from the first response for the second.

```sh
meu session connect --platform <android|ios> --device <device-id> --app <app-id> --endpoint <host:port>
meu exec 'export default function () { return runtimeStatus(); }' --session <sessionId>
```

Check that exec returns `ok: true` and that `result.platform`, `result.appId` and `result.releaseVersion` match the selected build, with `result.available: true`. After verification (including failure), close the session with `meu session close --session <sessionId>` if connect returned `result.reused: false`. Leave a reused session open.

Report the target, build variant or configuration, selected Release, changed files, actual connect command and runtime result. If a build or device is unavailable, report the last verified step. For MCP users, include the helper’s `mcpCommand`.

**Other CLI setups.** For one-off use, prefix each CLI command with `npm exec --package=@agent-easy-use/mobile-easy-use@<maximumMcpVersion> --`. For an app pinned to a pre-1.0 Runtime, first check whether its compatible npm package provides the `meu` binary.
