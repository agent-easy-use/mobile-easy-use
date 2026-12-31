# override.source · 源码位置覆盖

## 使用场景

用 `override.source` 在指定源码行修改局部变量。Android 还支持提前返回。命中之前的代码已经执行。

## 示例

### 注册覆盖

```js
const overrideId = await override.source({ file: '/project/Cart.kt', line: 25 }, { count: 0 })
```

### 包含清理步骤的完整脚本

```js
export default async function() {
  // Android 示例。文件、行号和局部变量名须对应当前应用构建。
  const overrideId = await override.source(
    { file: '/project/Cart.kt', line: 25, condition: ({ get }) => get('count') > 0 },
    { count: 0 }
  )
  try {
    await drive.click('R.id.refresh')
    await drive.wait('R.id.empty_cart', 'visible')
    return true
  } finally {
    await override.remove(overrideId)
  }
}
```

## 参数

| 参数 | Android | iOS |
| --- | --- | --- |
| `definition` | file、line，可选同步 condition | file、line，可选同步 condition |
| `overrides` | 局部变量名映射到固定值或同步计算函数 | 支持的 JSON 值或同步计算函数 |
| `earlyReturn` | 固定值或同步函数，读取现场可用 get | 不支持 |

## 返回值

### 安装后得到什么

`const overrideId = await override.source(definition, overrides, earlyReturn)` 返回本次源码位置覆盖的覆盖 ID。Android 上目标类可能还在等待加载，因此拿到 ID时，源码行仍可能尚未绑定或命中。

| 调用 | 成功时得到 | 含义 |
| --- | --- | --- |
| `await override.source(...)` | `string` | 已注册覆盖请求。执行到目标位置且条件满足时，才会修改局部变量或提前返回。 |
| `await override.remove(overrideId)` | `undefined` | 本次覆盖已移除。此前执行过的变量写入、提前返回及业务副作用仍然有效。 |

### 如何判断覆盖是否生效

上例把命中时的局部变量 `count` 改为 0，然后等待空购物车控件出现。若等待和清理都成功，脚本返回 `true`，表示页面达到了预期状态。仅凭这个结果无法区分“覆盖触发了空状态”和“购物车原本就是空的”。

若要核对源码行及该处的变量值，可以先单独运行一次 [inspect.source](../inspect/source.md#返回值)，读取命中记录，再执行覆盖场景。SDK 的 `override.remove(overrideId)` 成功时只完成清理，调用方从它的返回值里取不到命中次数或变量快照。安装请求或移除请求失败时，对应的 await 会抛出异常。

## 补充说明

在 Android 上，仅需提前返回时可将第二个参数传为 `undefined`。

**iOS 写入限制**

只能修改局部变量，参数只读。选择变量初始化之后、使用之前的可执行行。实际可写的变量取决于构建时的优化设置。

- 支持数值和布尔值。
- 未优化的 Swift 构建还支持 `String`，以及字符串、整数、浮点数和布尔值的单层可选类型。用 `null` 表示 `nil`。
- 未优化的 Objective-C 构建还支持 `NSString`、`NSNumber`、`NSArray` 和 `NSDictionary`。传入对应的 JSON 值。用 `null` 表示 `nil`，集合中的 `null` 对应 `NSNull`。

**只修改 strong 引用的 Objective-C 对象变量。** MEU 按 strong 赋值，修改其他引用可能导致 App 崩溃。
