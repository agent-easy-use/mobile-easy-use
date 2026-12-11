---
name: to-android-run
description: Resolve one online USB Android device or running emulator, connect its App runtime, and execute exactly one supplied operation.
---

# To Android Run

Run exactly one supplied Android operation. Require `appId`; accept optional canonical ADB `deviceId` and device-side `runtimePort`, defaulting to 8484. Accept exactly one execution form:

1. `source`: an ES module exporting a default function.
2. `scriptPath + functionName`: one named Module export.
3. `scriptPath + naturalDescription`: read the matching `probe.d.ts` completely and select exactly one export. Stop on no match, ambiguity, or missing required arguments.

Optional `args` is one JSON value passed to the export. Do not convert between Inline and Module. If code is missing, first use `to-android-probe-script`.

## Target

Run `adb devices -l`. Eligible targets are entries in state `device` that are either running emulators or physical devices with a USB transport. Exclude wireless, offline, and unauthorized entries.

- Supplied `deviceId`: require an exact eligible match.
- Omitted `deviceId`: use the only eligible target; on zero or multiple matches, stop and report the available canonical IDs.

Do not boot devices or start emulators. Use `adb -s "<device-id>"` for every later ADB command.

## Connect

Prepare a free Host port mapped to `runtimePort`. Reuse only an exact serial/Host/device-port mapping. The default is:

```bash
adb -s "<device-id>" forward --no-rebind tcp:18484 tcp:8484
```

Choose another free Host port when 18484 is unavailable. Call `session` with action `connect` immediately; do not inspect or start the App first:

```js
session({ action: "connect", platform: "android", device: deviceId, app: appId, endpoint: `127.0.0.1:${hostPort}` })
```

Use the returned `structuredContent.sessionId` as the `session` argument for execution.

The server reuses a running App process or starts an installed App through its MEU Instrumentation and launcher Activity. If connect fails, report the error. Keep the shared session open after successful execution.

## Execute

For inline code, call `exec({ session, script: source, args })`. For a file, call `exec({ session, script: scriptPath + "#" + functionName, args })`. Execute once and return the tool response. A timeout may leave the operation running.
