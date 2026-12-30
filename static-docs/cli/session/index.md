# meu session

Connect to an app with MEU integrated and reuse the session for subsequent calls.

## Typical usage

Replace `com.example.shop` with the ID of your installed app. With one available Android device, MEU selects it automatically.

```sh
meu session connect --platform android --app com.example.shop
```

```json
{"sessionId":"s-k7m2","reused":false}
```

To find this session again, list ready sessions.

```sh
meu session list
```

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

Close the session when you finish. Use the `sessionId` you received. Here it is `s-k7m2`.

```sh
meu session close --session s-k7m2
```

```json
{"closed":true}
```

## Subcommands

| Subcommand | Purpose |
| --- | --- |
| [connect](./connect.md) | Connect or reuse an existing connection |
| [list](./list.md) | List ready sessions and their IDs |
| [close](./close.md) | Close a session and release resources |

On a nonzero exit, read `error.code` and `error.message`.
