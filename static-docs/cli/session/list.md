# meu session list

List all sessions on this service, including pending connections.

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
| `sessions[].sessionId` | string | Session ID, possibly absent while connecting. |
| `sessions[].state` | string | Session state such as connecting, ready, or closing. |
| `sessions[].platform` | string | App platform. |
| `sessions[].deviceId` | string | Device ID. |
| `sessions[].appId` | string | App ID. |
| `sessions[].endpoint` | object | App endpoint with host and port. |
