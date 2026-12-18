# meu session list

只列出当前后台已就绪的会话。没有就绪会话时返回 `{"sessions":[]}`。

## 示例

```sh
meu session list
```

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `sessions` | array | 会话列表，每个元素是一条会话记录。 |
| `sessions[].sessionId` | string | 会话 ID。 |
| `sessions[].platform` | string | 应用所在平台。 |
| `sessions[].deviceId` | string | 设备标识。 |
| `sessions[].appId` | string | 应用标识。 |
