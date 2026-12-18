# meu session close

关闭指定会话，并释放该应用连接占用的资源。请将示例中的 ID 替换为 list 返回的会话 ID。

## 示例

```sh
meu session close --session SESSION_ID
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--session` | 可选 | 关闭的会话 ID。后台有多条会话记录时必填，正在连接的记录也计入总数。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `closed` | boolean | 成功关闭为 true。没有会话或指定的 ID 不存在时为 false。 |
