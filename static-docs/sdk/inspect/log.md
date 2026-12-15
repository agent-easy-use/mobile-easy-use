# inspect.log · 日志观察

`inspect.log.watch(tags)` 创建日志订阅。先安装订阅，再触发应用操作，最后用 watchId 取回这段时间的日志。

## 使用场景

在操作应用之前开始采集指定标签的日志。下面记录 Android ApiDemo 从点击菜单到进入输入页期间发出的日志。

## 示例

```js
export default async function() {
  const watchId = await inspect.log.watch(['MEU.ApiDemo'])
  let snapshot
  try {
    const click = await drive.click('R.id.api_menu_input')
    if (!click.ok) throw new Error(click.error.message)
    const ready = await drive.wait('R.id.api_input_root', 'visible')
    if (!ready.ok) throw new Error(ready.error.message)
  } finally {
    snapshot = await inspect.stop(watchId)
  }
  return snapshot
}
```

## 参数

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `tags` | string[]，必填 | 非空标签数组。Android 精确匹配日志的 tag，iOS 匹配 NSLog 消息开头的 `[tag]`。 |

| 平台与语言 | 应用源码 | 标签取自 |
| --- | --- | --- |
| Android · Java | `Log.d("Checkout", "started");` | `Log.d` 的第一个参数 |
| iOS · Objective-C | `NSLog(@"[Checkout] started");` | 消息开头的 `[Checkout]` |
| iOS · Swift | `NSLog("[Checkout] started")` | 消息开头的 `[Checkout]` |

以上三例都用 `await inspect.log.watch(['Checkout'])` 开始观察。

## 返回值

### watch 返回 watchId

`const watchId = await inspect.log.watch(tags)` 成功后得到会话内的字符串 ID。参数无效或安装失败时，watch 返回的 Promise 会拒绝。

| 成员 | 类型 | 如何使用 |
| --- | --- | --- |
| `inspect.current(watchId)` | Promise，解析为快照 | 查看从订阅开始到现在的累计记录。读取后仍继续采集。 |
| `inspect.stop(watchId)` | Promise，解析为快照 | 结束采集，返回最终累计记录。上面的示例把这份快照返回给调用方。 |

### current 和 stop 返回快照

以下是 Android 上收到一条日志时的示意结果，字段值仅用于说明格式：

```json
{
  "ok": true,
  "data": [{
    "timestamp": "2026-01-15T09:30:00.000Z",
    "threadId": 1024,
    "threadName": "main",
    "tag": "MEU.ApiDemo",
    "level": "i",
    "message": "Input page opened"
  }],
  "error": null
}
```

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `ok` | boolean | 本次读取或停止是否成功。成功且尚无匹配日志时，data 为空数组。 |
| `data` | 日志记录数组 | 到本次读取为止已经采集的日志；采集出错时仍可能有部分记录。 |
| `error` | string 或 null | 成功时为 null；失败时说明采集或清理错误。 |
| `data[].timestamp` | string | 记录采集时间。 |
| `data[].threadId` | number | 发出日志的线程 ID。 |
| `data[].threadName` | string 或 null | 能够取得时记录线程名。 |
| `data[].tag` | string | 匹配到的标签。 |
| `data[].level` | string 或 null | Android 记录日志级别；iOS 此字段可以为 null。 |
| `data[].message` | string | 采集到的消息正文。 |

## 补充说明

Android 支持观察当前应用的 Java/Kotlin 代码通过 `android.util.Log.d/i/w/e` 写入的文本日志。采集发生在系统日志级别过滤之前，因此订阅可能收到 logcat 中看不到的记录。

按场景限定采集时间。单个订阅最多保留 10000 条记录，并有 2 × 1024 × 1024 个 UTF-16 单元的文本预算。达到容量限制后，快照会携带错误及部分记录，仍需停止观察。
