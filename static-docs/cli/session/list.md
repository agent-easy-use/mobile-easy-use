# meu session list

List ready sessions on this service. If none are ready, the command returns `{"sessions":[]}`.

## Example

```sh
meu session list
```

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `sessions` | array | Array of session records. |
| `sessions[].sessionId` | string | Session ID. |
| `sessions[].platform` | string | App platform. |
| `sessions[].deviceId` | string | Device ID. |
| `sessions[].appId` | string | App ID. |
