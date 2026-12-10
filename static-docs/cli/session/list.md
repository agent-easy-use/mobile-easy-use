# meu session list

列出该后台持有的会话，包括正在连接的记录。

## 示例

```sh
meu session list
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result` | array | 会话列表，每个元素是一条会话记录。 |
| `result[].sessionId` | string | 会话 ID，连接中的记录可缺省。 |
| `result[].state` | string | 会话状态，如 connecting、ready 或 closing。 |
| `result[].platform` | string | 应用所在平台。 |
| `result[].deviceId` | string | 设备标识。 |
| `result[].appId` | string | 应用标识。 |
| `result[].endpoint` | object | 应用端点，含 host 和 port。 |
