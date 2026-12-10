# inspect.log · 日志观察

`inspect.log.watch(tags)` 创建日志订阅。先安装订阅，再触发应用操作，最后从观察对象中取回这段时间的日志。

## 使用场景

在操作应用之前开始采集指定标签的日志。下面记录 Android ApiDemo 从点击菜单到进入输入页期间发出的日志。

## 示例

```js
export default async function() {
  const watcher = await inspect.log.watch(['MEU.ApiDemo'])
  let snapshot
  try {
    const click = await drive.click('R.id.api_menu_input')
    if (!click.ok) throw new Error(click.error.message)
    const ready = await drive.wait('R.id.api_input_root', 'visible')
    if (!ready.ok) throw new Error(ready.error.message)
  } finally {
    snapshot = await watcher.stop()
  }
  return snapshot
}
```

## 参数

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `tags` | string[]，必填 | 非空标签数组。Android 精确匹配 liblog tag；iOS 匹配 NSLog 的 [tag] 前缀，入参省略方括号。 |

## 返回值

### watch 返回观察对象

`const watcher = await inspect.log.watch(tags)` 成功后得到一个保留在应用内的对象。参数无效或安装失败时，watch 返回的 Promise 会拒绝。

| 成员 | 类型 | 如何使用 |
| --- | --- | --- |
| `watcher.status` | `'registered'` 或 `'removed'` | 表示订阅的安装状态。清理失败且仍为 registered 时，可再次调用 stop。 |
| `watcher.current()` | Promise，解析为快照 | 查看从订阅开始到现在的累计记录。读取后仍继续采集。 |
| `watcher.stop()` | Promise，解析为快照 | 结束采集，返回最终累计记录。上面的示例把这份快照返回给调用方。 |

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

按场景限定采集时间。单个订阅最多保留 10000 条记录，并有 2 × 1024 × 1024 个 UTF-16 单元的文本预算。达到容量限制后，快照会携带错误及部分记录，仍需停止观察。
