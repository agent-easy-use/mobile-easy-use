# meu session list

List ready sessions on this service. If none are ready, the command returns `{"sessions":[]}`.

## Example

```sh
meu session list
```

Example response

```json
{
  "sessions": [
    {
      "sessionId": "s-k7m2",
      "platform": "android",
      "deviceId": "emulator-5554",
      "appId": "com.example.shop"
    }
  ]
}
```

With several ready sessions, select one by app and device. For example, use `meu inspect ui screenshot --session s-k7m2`.

## Return value

| Field | Type | Description |
| --- | --- | --- |
| `sessions` | array | Array of session records. |
| `sessions[].sessionId` | string | Session ID. |
| `sessions[].platform` | string | App platform. |
| `sessions[].deviceId` | string | Device ID. |
| `sessions[].appId` | string | App ID. |
