---
name: to-ios-run
description: Resolve one USB iOS device or running simulator, connect its App runtime with MCP-managed idempotent loading, and execute exactly one supplied operation.
---

# To iOS Run

Run exactly one supplied iOS operation. Require `appId`; accept optional canonical `deviceId` and device-side `runtimePort`, defaulting to 8484. Accept exactly one execution form:

1. `source`: an ES module exporting a default function.
2. `scriptPath + functionName`: one named Module export.
3. `scriptPath + naturalDescription`: read the matching `probe.d.ts` completely and select exactly one export. Stop on no match, ambiguity, or missing required arguments.

Optional `args` is one JSON value passed to the export. Do not convert between Inline and Module. If code is missing, first use `to-ios-probe-script`.

## Target

Discover currently booted CoreSimulator devices and currently available USB CoreDevice devices. Exclude shutdown simulators and network-only, unavailable, unpaired, or unusable physical devices.

- Supplied `deviceId`: require an exact eligible match.
- Omitted `deviceId`: use the only eligible target; on zero or multiple matches, stop and report canonical IDs, names, and kinds.

Do not boot devices or simulators. For a simulator, use its UDID as `deviceId`.

For a physical device, resolve both IDs once: use the CoreDevice ID for MCP `deviceId` and `devicectl --device`, and the hardware UDID for `iproxy -u`.

## Connect

For a simulator, connect directly to `127.0.0.1:runtimePort` and set `hostPort = runtimePort`.

For a USB device, reserve two adjacent host ports for the shared session. Forward the first to `runtimePort` and the second to the XCTest Runner on device port 8485. Reuse mappings only when the hardware UDID and ports match. The ordinary default is:

```bash
iproxy -u "<hardware-udid>" 28484:8484 28485:8485
```

Physical-device signing uses the configuration prepared by `to-ios-integrate`, and attempts to rebuild and sign the Runner when its cached signing is invalid. For signing errors, follow that skill’s signing setup/repair path before retrying `connect`.

Choose another adjacent pair when either host port is occupied. Call `session` with action `connect` once:

```js
session({ action: "connect", platform: "ios", device: deviceId, app: appId, endpoint: `127.0.0.1:${hostPort}` })
```

Use the returned `structuredContent.sessionId` as the `session` argument for execution.

For a new or replacement iOS connection, MCP resolves the target kind and runs the idempotent LLDB Loader before creating the Frida connection. The Loader preserves an already-running App or launches it when absent. It accepts only `loaded` or `already-loaded`, requires each bridge/runtime image exactly once, detaches LLDB, and then proceeds with Frida attach. An already-loaded App is verified without loading either dylib again.

Return other `connect` failures without retrying. Do not invoke the Loader separately, install Apps, or close the shared session after success.

## Execute

For inline code, call `exec({ session, script: source, args })`. For a file, call `exec({ session, script: scriptPath + "#" + functionName, args })`. Execute once and return the tool response. A timeout may leave the operation running.
