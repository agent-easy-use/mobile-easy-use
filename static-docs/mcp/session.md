# session

Connect to an app with MEU integrated and reuse the session for subsequent calls.

## Typical usage

Call `session.list` to find the session ID for subsequent operations.

```json
{}
```

## Session tools

| Tool | Purpose |
| --- | --- |
| [session.connect](#connect) | Connect or reuse an existing connection |
| [session.list](#list) | List session states and IDs |
| [session.close](#close) | Close a session and release resources |

Read results from `structuredContent`. Check `isError` on failure.

## session.connect {#connect}

Connect to an app with MEU integrated. Connecting to the same app on the same device reuses the session.

On iOS, MEU starts the app on the first connection and restarts it if it’s already running. Later connections reuse the running app when possible.

MEU selects the only available device on the requested platform. If several are available on that platform, specify `device`.

For `DEVICE_UNAVAILABLE`, see [Prepare a device](../intro/device.md) or run `meu help device` in a terminal for USB and Wi-Fi instructions.

### Example

```json
{
  "platform": "android",
  "device": "emulator-5556",
  "app": "com.agenteasyuse.mobileeasyuse.apidemo"
}
```

### Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `platform` | Required | android or ios. |
| `device` | Optional | Android serial or iOS UDID. |
| `app` | Required | Android application ID or iOS bundle ID. |
| `progress` | Optional | Print progress to stderr (default on iOS). |
| `no-progress` | Optional | Disable progress. Takes precedence when both flags are set. |

### Result

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.sessionId` | string | Session ID for subsequent operations. |
| `structuredContent.platform` | string | android or ios. |
| `structuredContent.deviceId` | string | Connected device. |
| `structuredContent.appId` | string | Connected app. |
| `structuredContent.reused` | boolean | True for a reused session. |

`MULTIPLE_DEVICES` lists the candidates. For `TARGET_CONFLICT`, close the conflicting session first.

## session.list {#list}

List all sessions on this service, including pending connections.

### Example

```json
{}
```

### Result

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.sessions` | array | Array of session records. |
| `structuredContent.sessions[].sessionId` | string | Session ID, possibly absent while connecting. |
| `structuredContent.sessions[].state` | string | Session state such as connecting, ready, or closing. |
| `structuredContent.sessions[].platform` | string | App platform. |
| `structuredContent.sessions[].deviceId` | string | Device ID. |
| `structuredContent.sessions[].appId` | string | App ID. |

## session.close {#close}

Close a session using the ID returned by `session.list`.

On iOS, the app and XCTest keep running after you close the session so you can reconnect. Stopping the MEU server or connecting to another app on the same device ends XCTest and may also close the app.

### Example

```json
{
  "session": "SESSION_ID"
}
```

### Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `session` | Optional | Session ID. Required when multiple sessions exist, including pending connections. |

### Result

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.closed` | boolean | True if a session was closed. False if no sessions exist or the specified ID was not found. |
