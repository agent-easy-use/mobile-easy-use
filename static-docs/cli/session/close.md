# meu session close

关闭指定会话，并释放该应用连接占用的资源。请将示例中的 ID 替换为 list 返回的会话 ID。

## 示例

```sh
meu session close --session SESSION_ID
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--session` | 可选 | 关闭的会话 ID。省略时后台必须恰有一条会话记录。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result` | boolean | 成功关闭为 true；显式指定的 ID 不存在时为 false。 |
