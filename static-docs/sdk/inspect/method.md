# inspect.method · 方法观察

## 使用场景

需要知道购物车刷新时 getCount 是否被调用、返回了多少、耗时多久时，观察业务方法。

## 示例

Android 示例。将示例中的类名、方法和控件替换为应用实际定义。

```js
export default async function() {
  const watcher = await inspect.method.watch(
    { className: 'com.example.Cart', method: 'getCount', argumentTypes: [] },
    { leave: ({ result }) => ({ count: Number(result) }), stack: 2 }
  )
  let snapshot
  try {
    const click = await drive.click('R.id.refresh')
    if (!click.ok) throw new Error(click.error.message)
    const ready = await drive.wait('R.id.cart_ready', 'visible')
    if (!ready.ok) throw new Error(ready.error.message)
  } finally {
    snapshot = await watcher.stop()
  }
  return snapshot
}
```

## 参数

| 参数 | Android | iOS |
| --- | --- | --- |
| `definition` | className、method，可用 argumentTypes 指定重载 | className、selector，如 `'- count'` 或 `'+ sharedCart'` |
| `definition.filter` | 按原方法实参同步筛选 | 按原方法的 ABI 实参同步筛选 |
| `options.enter / leave` | 回调接收 receiver、args；退出时还可读 result、exception | receiver 为 ObjC 对象，args 和 result 为原生 ABI 值，exception 为 undefined |
| `options.stack` | 可选栈帧数，默认 0 | 同左 |

## 返回值

### watch 返回观察对象

`const watcher = await inspect.method.watch(definition, options)` 成功后得到一个观察对象。安装失败时 Promise 会拒绝。上面的示例调用 `stop()`，将最终快照作为脚本结果返回。

| 成员 | 类型 | 如何使用 |
| --- | --- | --- |
| `watcher.status` | `'registered'` 或 `'removed'` | 查看观察任务是否已移除。清理失败且仍为 registered 时，可在同一对象上重试 stop。 |
| `watcher.current()` | Promise，解析为快照 | 读取累计记录，读取后继续采集。 |
| `watcher.stop()` | Promise，解析为快照 | 停止观察并读取最终记录。 |

### current 和 stop 返回快照

下面是 Android 上一次调用正常返回的示意快照。示例中的 `leave` 回调把业务方法的返回值提取为 `count`，因此从 `data[0].leave.count` 读到商品数量 3。

```json
{
  "ok": true,
  "data": [{
    "callId": 1,
    "timestamp": "2026-01-15T09:30:00.000Z",
    "threadId": 1024,
    "threadName": "main",
    "status": "returned",
    "durationMs": 1.4,
    "leave": { "count": 3 },
    "stack": [{
      "className": "com.example.Cart",
      "methodName": "getCount",
      "signature": "Lcom/example/Cart;,getCount,()I",
      "fileName": "Cart.kt",
      "lineNumber": 25
    }]
  }],
  "error": null
}
```

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `ok` | boolean | 本次采集或清理是否成功。 |
| `data` | 记录数组 | 截至读取时已收集的记录，采集失败时也可能保留部分数据。 |
| `error` | string 或 null | 成功时为 null，失败时说明原因。 |

### data 中的一次方法调用

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `callId` | number | 本观察任务中的调用编号，可用来对照两次快照里的同一次调用。 |
| `timestamp` | string | 进入方法的采集时间。 |
| `threadId`、`threadName` | number、string 或 null | 执行调用的线程 ID 与名称。 |
| `status` | string | running 表示仍在执行，returned 表示已返回；Android 还可记录 threw，表示原方法抛出异常。 |
| `durationMs` | number 或 null | 调用耗时（毫秒）。尚在执行或未取得耗时时为 null。 |
| `enter`、`leave` | object，可选 | 相应回调返回的命名字段。需要读取实参或业务返回值时，在回调中显式提取。 |
| `stack` | 栈帧数组，可选 | 指定栈深并采集成功时提供。Android 帧包含类、方法及签名；iOS 帧包含地址、模块和符号名。源码文件或行号可能为 null。 |

成功快照中 `data: []` 表示尚未记录匹配调用。已有 running 记录时，后续 current 可能看到同一 callId 变为 returned。stop 会结束观察，最终快照仍可能含有 running 记录。

## 补充说明

回调同步返回命名字段对象，宜在现场复制业务值。Android 目标方法已有观察或替换时，再次安装会失败。停止观察时，进行中的业务调用可能还没有结束。
