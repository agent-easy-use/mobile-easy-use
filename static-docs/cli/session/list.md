# meu session list

List ready sessions on this service. If none are ready, the command returns `{"sessions":[]}`.

## Example

```sh
meu session list
```

## Parameters

| Parameter | Requirement | Description |
| --- | --- | --- |
| `--port` | Optional | Local service port (integer). Defaults to the client setting, usually 48484. |

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `sessions` | array | Array of session records. |
| `sessions[].sessionId` | string | Session ID. |
| `sessions[].platform` | string | App platform. |
| `sessions[].deviceId` | string | Device ID. |
| `sessions[].appId` | string | App ID. |
