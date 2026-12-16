# meu session connect

Connect to a prepared app endpoint. Matching device, app, and endpoint reuse the existing session.

After installation, check ADB access and set up port forwarding. MEU starts the Android app or uses its running main process. See the [integration guide](../../intro/integration.md).

## Example

```sh
meu session connect --platform android \
  --device emulator-5556 \
  --app com.agenteasyuse.mobileeasyuse.apidemo \
  --endpoint 127.0.0.1:28484
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--platform` | Required | android or ios. |
| `--device` | Required | Device ID (UDID on iOS). |
| `--app` | Required | Android application ID or iOS bundle ID. |
| `--endpoint` | Required | App endpoint such as `127.0.0.1:28484` or `[::1]:28484`. |
| `--progress` | Optional | Print progress to stderr (default on iOS). |
| `--no-progress` | Optional | Disable progress. Takes precedence when both flags are set. |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `result.sessionId` | string | Session ID for subsequent operations. |
| `result.platform` | string | android or ios. |
| `result.deviceId` | string | Connected device. |
| `result.appId` | string | Connected app. |
| `result.endpoint` | object | App endpoint with host and port. |
| `result.reused` | boolean | True for a reused session. |

Configure the app `--endpoint` separately from the service `--port`. A different endpoint for an existing session produces `TARGET_CONFLICT`. An endpoint occupied by another target produces `ENDPOINT_IN_USE`.
