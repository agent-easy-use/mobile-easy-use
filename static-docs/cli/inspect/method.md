# meu inspect method

记录指定方法的调用。

## 示例

调用者保存启动响应中的 `result.watchId`。下面用 `jq` 提取 ID，后续命令使用同一会话。

```sh
watch_id=$(meu inspect method --class CartViewController --selector='- refresh:' | jq -er '.result.watchId')
# 在应用中触发目标方法
meu inspect current "$watch_id"
meu inspect stop "$watch_id"
```

需要中途查看时可多次调用 `current`，每次都返回从开始观察至今的累计记录。采集结束时调用 `stop`，它返回最后一次快照并释放该 ID。

## Swift 方法没有观测记录

先核对运行时类名（通常是 `ModuleName.ClassName`）、方法的 Objective-C selector，以及安装 watch 后是否实际触发了该方法。即使类继承自 `NSObject`，也要确认具体方法对 Objective-C 可见，且这次调用经过 Objective-C 消息派发。

确实需要从 Swift 调用处观察该方法时，可对签名兼容 Objective-C 的方法使用 `@objc dynamic`。`@objc` 暴露 selector，`dynamic` 让 Swift 调用通过动态派发。`@objcMembers` 本身不能保证这一点。若只需确认业务结果，也可以观察已有的完成日志。

## 参数

表中的[回调模块](../exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--class` | 必填 | 目标类名。Android 使用完整 Java 类名，iOS 使用 Objective-C 类名。 |
| `--method` | Android 必填 | Java 方法名，与 iOS selector 二选一。 |
| `--argument-types` | 可选 | Android 参数类型数组，用于选定重载；空数组表示无参。 在 shell 中按 JSON 文本传入。 |
| `--selector` | iOS 必填 | Objective-C selector，含实例或类方法前缀，例如 `- refresh:`。 |
| `--stack` | 可选 | 采集调用栈的深度，非负整数，默认 0。 |
| `--filter-js` | 可选 | 回调模块。函数接收原方法实参，返回 true 时处理该调用。 |
| `--enter-js` | 可选 | 回调模块。函数接收 `{ receiver, args }`，返回要记录的 JSON 字段对象。 |
| `--leave-js` | 可选 | 回调模块。函数接收 `{ receiver, args, result, exception }`，返回要记录的 JSON 字段对象。iOS 的 `exception` 为 `undefined`。 |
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
