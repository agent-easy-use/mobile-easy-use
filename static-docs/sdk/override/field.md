# override.field · 字段与属性

## 使用场景

临时替换 Android 字段或 iOS 实例属性，在场景结束时恢复安装前保存的值。下面调整 iOS 控件的透明度，并保存验证截图。

## 示例

```js
export default async function() {
  const view = await element.findUiView('cart.badge')
  if (!view) throw new Error('cart.badge was not found')
  const overrideId = await common.runOnMainThread(() =>
    override.field({ instance: view, property: 'alpha' }, 0.5)
  )
  try {
    return await inspect.ui.screenshotElementInWindow(view)
  } finally {
    await override.remove(overrideId)
  }
}
```

## 参数

| 平台和目标 | definition | value |
| --- | --- | --- |
| Android 静态字段 | `{className, field}` | 与字段类型兼容的直接值 |
| Android 实例字段 | `{instance, field}`，instance 为 Java 包装对象 | 同上 |
| iOS 实例属性 | `{instance, property}`，instance 为 Objective-C 对象 | 可传给属性 setter 的直接值，属性需有可用的访问器 |

## 返回值

### 安装后得到什么

`const overrideId = await override.field(definition, value)` 会保存目标当前值，写入新值，再返回覆盖 ID。举例来说，假设徽标原来的 alpha 为 1，上例安装后为 0.5，移除时会写回 1。

| 调用 | 成功时得到 | 此时目标的状态 |
| --- | --- | --- |
| `await override.field(...)` | `string` | 新值已写入。原值由 SDK 保存，供移除时恢复。 |
| `await override.remove(overrideId)` | `undefined` | 安装前保存的值已写回。即使应用在覆盖期间又修改了该字段，也会写回安装前的值。 |

### 如何读取示例的结果

上例先截图，再在 finally 中调用 `await override.remove(overrideId)` 恢复 UIKit 属性。因此 `main()` 返回的是覆盖期间的截图信息。调用方读取 `filePath` 查看 alpha 为 0.5 时的画面；要核实恢复后的值，可在主线程上再次读取该属性。

目标字段不存在、属性缺少访问器或已经被覆盖时，安装会抛出异常。写回原值失败时，等待移除的调用也会抛出异常。

## 补充说明

UIKit 属性的 getter 和 setter 应在主线程调用，示例在主线程安装，SDK 在移除时调度回主线程。字段只在安装时写一次，应用后续仍可更新。Android 通过 className 和 instance 二选一确定目标。重复覆盖同一字段或属性时，先移除已有覆盖。查找目标对象见[元素定位](../../intro/element.md)。
