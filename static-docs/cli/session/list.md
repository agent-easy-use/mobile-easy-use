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
| `result` | array | Array of session records. |
| `result[].sessionId` | string | Session ID, possibly absent while connecting. |
| `result[].state` | string | Session state such as connecting, ready, or closing. |
| `result[].platform` | string | App platform. |
| `result[].deviceId` | string | Device ID. |
| `result[].appId` | string | App ID. |
| `result[].endpoint` | object | App endpoint with host and port. |
