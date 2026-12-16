# meu inspect log

按标签收集后续日志。

## 示例

| 平台与语言 | 应用源码 | 标签取自 |
| --- | --- | --- |
| Android · Java | `Log.d("Checkout", "started");` | `Log.d` 的第一个参数 |
| iOS · Objective-C | `NSLog(@"[Checkout] started");` | 消息开头的 `[Checkout]` |
| iOS · Swift | `NSLog("[Checkout] started")` | 消息开头的 `[Checkout]` |

这三段代码都用 `--tag Checkout` 观察。先启动观察，再触发打印日志的操作。

调用者保存启动响应中的 `result.watchId`。下面用 `jq` 提取 ID，后续命令使用同一会话。

```sh
watch_id=$(meu inspect log --tag Checkout | jq -er '.result.watchId')
# 触发会输出该标签日志的操作
meu inspect current "$watch_id"
meu inspect stop "$watch_id"
```

需要中途查看时可多次调用 `current`，每次都返回从开始观察至今的累计记录。采集结束时调用 `stop`，它返回最后一次快照并释放该 ID。

## 触发操作后没有日志

先启动 watch，再触发操作，并确认当前构建启用了对应日志。Android 按实际输出的 tag 精确匹配；使用日志封装时，检查它最终传出的 tag。iOS 检查 `NSLog` 消息开头的 `[TAG] ` 前缀。Swift 的 `print` 和 `os_log` 不在这个 watch 的采集范围内。

要确认异步操作是否完成，优先观察完成或失败回调里的日志。需要补充日志时，记录稳定的事件名和必要的结果，避免输出敏感数据。

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--tag` | 必填 | 日志标签；Android 精确匹配日志的 tag，iOS 匹配 NSLog 消息的标签前缀。多个标签重复传此选项。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.watchId` | string | 启动观察时返回的 ID，仅在创建它的会话内有效。 |

`current` 和 `stop` 返回相同结构的快照。

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.ok` | boolean | 本次采集是否成功。 |
| `result.data` | array | 累计记录，采集失败时也可能包含部分数据。 |
| `result.error` | string / null | 采集失败的原因，成功时为 null。 |
