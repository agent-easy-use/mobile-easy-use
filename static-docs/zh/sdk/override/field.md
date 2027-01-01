# override.field · 字段与属性

## 使用场景

临时替换 Android 字段或 iOS 实例属性，在场景结束时恢复安装前保存的值。下面以应用的配置对象为例，临时调整购物车数量上限。请替换为应用实际的类名、访问方法和属性名。

## 示例

### 已有 `settings` 实例时

```js
const overrideId = await override.field({ instance: settings, property: 'itemLimit' }, 5)
```

### 包含清理步骤的完整脚本

```js
export default async function() {
  const settings = ObjC.classes.CartSettings.sharedSettings()
  const overrideId = await override.field({ instance: settings, property: 'itemLimit' }, 5)
  try {
    return Number(settings.itemLimit())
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

`const overrideId = await override.field(definition, value)` 会保存目标当前值，写入新值，再返回覆盖 ID。举例来说，假设原来的数量上限是 20，上例安装后为 5，移除时会写回 20。

| 调用 | 成功时得到 | 此时目标的状态 |
| --- | --- | --- |
| `await override.field(...)` | `string` | 新值已写入。原值由 SDK 保存，供移除时恢复。 |
| `await override.remove(overrideId)` | `undefined` | 安装前保存的值已写回。即使应用在覆盖期间又修改了该字段，也会写回安装前的值。 |

### 如何读取示例的结果

示例返回覆盖期间读到的数量上限（5）。函数返回前，finally 会恢复安装时保存的值。

目标字段不存在、属性缺少访问器或已经被覆盖时，安装会抛出异常。写回原值失败时，等待移除的调用也会抛出异常。

## 补充说明

安装覆盖和恢复原值均无执行线程保证。若目标字段或属性有线程要求，调用方需在两次访问时分别满足。字段只在安装时写一次，应用后续仍可更新。Android 通过 className 和 instance 二选一确定目标。重复覆盖同一字段或属性时，先移除已有覆盖。查找目标对象见[元素定位](../../intro/element.md)。
