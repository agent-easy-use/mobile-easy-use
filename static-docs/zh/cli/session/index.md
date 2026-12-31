# meu session

连接已接入 MEU 的应用，并在后续调用中复用同一会话。

## 常见调用

将 `com.example.shop` 换成已安装的应用 ID。只有一台可用 Android 设备时，MEU 会自动选择它。

```sh
meu session connect --platform android --app com.example.shop
```

```json
{"sessionId":"s-k7m2","reused":false}
```

需要再次查找此会话时，列出已就绪的会话。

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

用完后关闭会话。请使用实际返回的 `sessionId`，这里以 `s-k7m2` 为例。

```sh
meu session close --session s-k7m2
```

```json
{"closed":true}
```

## 二级子命令

| 子命令 | 用途 |
| --- | --- |
| [connect](./connect.md) | 连接应用，或复用已有连接 |
| [list](./list.md) | 查看就绪会话及其 ID |
| [close](./close.md) | 关闭会话并释放资源 |

退出码非零时，读取 `error.code` 和 `error.message`。
