# override.source · 源码位置覆盖

## 使用场景

只有在特定源码行命中时才需要改变局部值或提前返回，可使用 override.source。断点之前的代码已经执行。

## 示例

```js
export default async function() {
  // Android 示例。文件、行号和局部变量名须对应当前应用构建。
  const overrideId = await override.source(
    { file: '/project/Cart.kt', line: 25, condition: ({ get }) => get('count') > 0 },
    { count: 0 }
  )
  try {
    const click = await drive.click('R.id.refresh')
    if (!click.ok) throw new Error(click.error.message)
    return await drive.wait('R.id.empty_cart', 'visible')
  } finally {
    await override.remove(overrideId)
  }
}
```

## 参数

| 参数 | Android | iOS |
| --- | --- | --- |
| `definition` | file、line，可选同步 condition | 源码 file、line 或 SDK 地址形式，可选原生条件表达式 |
| `overrides` | 局部变量名映射到固定值或同步计算函数 | 局部变量名映射到 LLDB 表达式字符串 |
| `earlyReturn` | 固定值或同步函数，读取现场可用 get | 与返回类型兼容的原生表达式字符串 |

## 返回值

### 安装后得到什么

`const overrideId = await override.source(definition, overrides, earlyReturn)` 返回本次源码位置覆盖的覆盖 ID。Android 上目标类可能还在等待加载，因此拿到 ID时，源码行仍可能尚未绑定或命中。

| 调用 | 成功时得到 | 含义 |
| --- | --- | --- |
| `await override.source(...)` | `string` | 已注册覆盖请求。执行到目标位置且条件满足时，才会修改局部变量或提前返回。 |
| `await override.remove(overrideId)` | `undefined` | 本次覆盖已移除。此前执行过的变量写入、提前返回及业务副作用仍然有效。 |

### 如何判断覆盖是否生效

上例把命中时的局部变量 `count` 改为 0，然后等待空购物车控件出现。若等待和清理都成功，脚本返回 `{"ok": true}`，表示页面达到了预期状态。仅凭这个结果无法区分“覆盖触发了空状态”和“购物车原本就是空的”。

若要核对源码行及该处的变量值，可以先单独运行一次 [inspect.source](../inspect/source.md#返回值)，读取命中记录，再执行覆盖场景。SDK 的 `override.remove(overrideId)` 成功时只完成清理，调用方从它的返回值里取不到命中次数或变量快照。安装请求或移除请求失败时，对应的 await 会抛出异常。

## 补充说明

变量映射和提前返回至少提供一项。只提前返回时可将第二个参数传为 undefined。iOS 的 Swift 提前返回存在 ABI 限制，即使调试器报告成功，调用方也可能收到错误值；验证 Swift 场景时优先覆盖局部变量。可先通过[源码位置观察](../inspect/source.md)核对实际命中，再决定是否安装覆盖。
