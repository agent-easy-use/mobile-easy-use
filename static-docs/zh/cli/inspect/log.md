# meu inspect log

按标签收集后续日志。

## 示例

先启动观察，再触发带有 `Checkout` 标签的日志。

```sh
meu inspect log --tag Checkout
```

返回示例

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

在 App 中开始结算，再用实际返回的 ID 在同一会话中停止观察。

```sh
meu inspect stop watch-m5h2td00-a6k9rs-1
```

最终结果节选

```json
{"data":[{"tag":"Checkout","level":"d","message":"started"}]}
```

如需中途查看累计记录，在停止前用实际 ID 执行 `meu inspect current watch-m5h2td00-a6k9rs-1`。

### 如何选择日志标签

| 平台与语言 | 应用源码 | 标签取自 |
| --- | --- | --- |
| Android · Java | `Log.d("Checkout", "started");` | `Log.d` 的第一个参数 |
| iOS · Objective-C | `NSLog(@"[Checkout] started");` | 消息开头的 `[Checkout]` |
| iOS · Swift | `NSLog("[Checkout] started")` | 消息开头的 `[Checkout]` |

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--tag` | 必填 | 日志标签；Android 精确匹配日志的 tag，iOS 匹配 NSLog 消息的标签前缀。多个标签重复传此选项。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `watchId` | string | 启动观察时返回的 ID，仅在创建它的会话内有效。 |

`current` 和 `stop` 返回相同结构的快照。

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `data` | array | 累计记录，采集失败时也可能包含部分数据。 |
| `error` | object | 采集失败时，`code` 为 `CAPTURE_FAILED`，`message` 说明原因。命令保留已采集的 `data`，退出码为 1。 |

## 触发操作后没有日志

先启动 watch，再触发操作，并确认当前构建启用了对应日志。Android 按实际输出的 tag 精确匹配；使用日志封装时，检查它最终传出的 tag。iOS 检查 `NSLog` 消息开头的 `[TAG] ` 前缀。Swift 的 `print` 和 `os_log` 不在这个 watch 的采集范围内。

要确认异步操作是否完成，优先观察完成或失败回调里的日志。需要补充日志时，记录稳定的事件名和必要的结果，避免输出敏感数据。
