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

All three tools accept an integer `port` to select the service.

Read results from `structuredContent`. Check `isError` on failure.

## session.connect {#connect}

Connect to a prepared app endpoint. Matching device, app, and endpoint reuse the existing session.

Check ADB access and port forwarding after Android installation. MEU launches the app or uses its running main process. See the [integration guide](../intro/integration.md).

### Example

```json
{
  "platform": "android",
  "device": "emulator-5556",
  "app": "com.agenteasyuse.mobileeasyuse.apidemo",
  "endpoint": "127.0.0.1:28484"
}
```

### Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `platform` | Required | android or ios. |
| `device` | Required | Device ID (UDID on iOS). |
| `app` | Required | Android application ID or iOS bundle ID. |
| `endpoint` | Required | App endpoint such as `127.0.0.1:28484`, `[::1]:28484`, or `{"port":28484}`. Host defaults to 127.0.0.1. |
| `progress` | Optional | Print progress to stderr (default on iOS). |
| `no-progress` | Optional | Disable progress. Takes precedence when both flags are set. |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

### Result

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.sessionId` | string | Session ID for subsequent operations. |
| `structuredContent.platform` | string | android or ios. |
| `structuredContent.deviceId` | string | Connected device. |
| `structuredContent.appId` | string | Connected app. |
| `structuredContent.endpoint` | object | App endpoint with host and port. |
| `structuredContent.reused` | boolean | True for a reused session. |

A different endpoint for an existing session produces `TARGET_CONFLICT`. An endpoint occupied by another target produces `ENDPOINT_IN_USE`.

## session.list {#list}

List all sessions on this service, including pending connections.

### Example

```json
{}
```

### Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

### Result

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.sessions` | array | Array of session records. |
| `structuredContent.sessions[].sessionId` | string | Session ID, possibly absent while connecting. |
| `structuredContent.sessions[].state` | string | Session state such as connecting, ready, or closing. |
| `structuredContent.sessions[].platform` | string | App platform. |
| `structuredContent.sessions[].deviceId` | string | Device ID. |
| `structuredContent.sessions[].appId` | string | App ID. |
| `structuredContent.sessions[].endpoint` | object | App endpoint with host and port. |

## session.close {#close}

Close a session and release its resources. Replace the sample ID with one from list.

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
| `port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

### Result

| Field | Type | Description |
| --- | --- | --- |
| `structuredContent.closed` | boolean | True if a session was closed. False if no sessions exist or the specified ID was not found. |
