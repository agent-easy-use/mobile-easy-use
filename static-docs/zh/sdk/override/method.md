# override.method · 方法返回值

## 使用场景

临时指定方法返回值，验证依赖该值的业务分支。下面以 Android 购物车计数为例，展示刷新、等待空状态及移除覆盖的完整过程。

## 示例

### 注册覆盖

```js
const overrideId = await override.method({ className: 'com.example.Cart', method: 'getCount', argumentTypes: [] }, 0)
```

### 包含清理步骤的完整脚本

```js
export default async function() {
  const overrideId = await override.method(
    { className: 'com.example.Cart', method: 'getCount', argumentTypes: [] },
    0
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
| `definition` | className、method；可用 argumentTypes 区分重载 | className、selector，实例方法带 `- `，类方法带 `+ ` |
| `definition.filter` | 可选同步谓词，接收原方法实参，返回 true 时执行替换 | 同左，实参为原生 ABI 值 |
| `returnInstead` | Java bridge 可转换的值，或 `(...args) => value` | 匹配原方法返回 ABI 的值或同步函数，例如 BOOL 使用 0 / 1 |

## 返回值

### 安装后得到什么

`const overrideId = await override.method(definition, returnInstead)` 安装覆盖后，返回这次安装的覆盖 ID。上例的 `0` 是应用调用 `getCount()` 时收到的业务值；脚本持有的是 `overrideId`。

| 调用 | 成功时得到 | 含义 |
| --- | --- | --- |
| `await override.method(...)` | `string` | 替换已安装，之后匹配的调用使用指定的返回值或计算函数。 |
| `await override.remove(overrideId)` | `undefined` | 该层替换已移除，之后的调用使用先前的方法实现。 |

### 如何读取示例的结果

等待空状态成功后，示例显式返回 `true`。无论等待是否成功，`finally` 都会移除覆盖。

这个布尔值描述空状态是否出现。要确认移除后的界面表现，可以再次刷新，读取真实数量对应的页面。安装时找不到目标方法、Android 重载无法唯一确定，或清理时报错时，对应的 await 会抛出异常。

## 补充说明

筛选、计算返回值的回调都在调用现场运行，不能写成 async。筛选或回调抛错时实现会报告错误并回落到原方法。Android 会拒绝已有实现的目标，例如同一方法已有 watch；iOS SDK 的嵌套替换应按安装的相反顺序移除。
