# meu session close

使用 `meu session list` 返回的会话 ID 关闭指定会话。

在 iOS 上，关闭会话后，App 和 XCTest 会继续运行，方便你重新连接。停止 MEU 后台或在同一设备上连接其他 App 时，XCTest 会结束，原 App 也可能随之退出。

## 示例

请使用实际返回的 `sessionId`，这里以 `s-k7m2` 为例。

```sh
meu session close --session s-k7m2
```

```json
{"closed":true}
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--session` | 可选 | 关闭的会话 ID。后台有多条会话记录时必填，正在连接的记录也计入总数。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `closed` | boolean | 成功关闭为 true。没有会话或指定的 ID 不存在时为 false。 |
