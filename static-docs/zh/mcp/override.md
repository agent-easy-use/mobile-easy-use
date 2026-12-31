# override

为开发版应用临时设置测试条件。安装操作返回覆盖 ID，验证完成后可在同一会话中移除。以下方法、类和源码位置请替换为项目中的实际定义。

在应用内脚本中使用这些能力，参见 [SDK · override](../sdk/override/)。

## 常见调用

调用 `override.method` 临时替换方法返回值。

```json
{"class":"com.example.Cart","method":"getCount","argument-types":[],"return":0}
```

返回的 `structuredContent` 示例

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

刷新购物车，验证空购物车页面。即使检查失败，也要在同一会话调用 `override.remove`，传入实际返回的 ID。

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

## 覆盖能力

[override.method](#method) · [override.field](#field) · [override.source](#source)

可用 `session` 指定会话；恰有一个就绪会话时可以省略。

下文返回值位于 `structuredContent`。业务调用失败时检查 `isError`。

表中的[回调模块](../cli/exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

## override.method {#method}

临时替换方法返回值。固定值和回调返回值均需匹配原方法的返回类型，例如 iOS 的 `BOOL` 使用 `0` 或 `1`。

```json
{"class":"com.example.Cart","method":"getCount","argument-types":[],"return":0}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `class` | 必填 | 目标类名。Android 使用完整 Java 类名，iOS 使用 Objective-C 类名。 |
| `method` | Android 必填 | Java 方法名，与 iOS selector 二选一。 |
| `argument-types` | 可选 | Android 参数类型数组，用于选定重载；空数组表示无参。 |
| `selector` | iOS 必填 | Objective-C selector，含实例或类方法前缀，例如 `- refresh:`。 |
| `return` | 二选一 | 固定返回值，和 return-js 互斥。 |
| `return-js` | 二选一 | 回调模块。函数接收原方法实参，返回替换值。 |
| `filter-js` | 可选 | 回调模块。函数按声明顺序接收实参（iOS 省略 self 和 _cmd）。返回 true 时替换，返回 false 时执行原方法。例如对 `- allowsCount:` 使用 `export default count => count > 10`。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrideId` | string | 已安装的覆盖 ID，之后在同一会话用 `override.remove` 移除。 |

## override.field {#field}

安装时写入 Android 静态字段一次，应用随后仍可修改。移除时会写回安装前保存的值，覆盖期间应用对该字段的更新也会被覆盖。

要设置 Android 实例字段或 iOS 可写的 Objective-C 实例属性，可用 `exec` 调用 SDK。见 [override.field 示例](../sdk/override/field.md)。

```json
{"class":"com.example.CartSettings","field":"itemLimit","value":5}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `class` | 必填 | 字段所属的完整 Java 类名。 |
| `field` | 必填 | Android 静态字段名。 |
| `value` | 二选一 | 字段的固定 JSON 值，和 value-js 互斥。 |
| `value-js` | 二选一 | Android 回调模块。安装时调用一次无参函数，以返回值设置静态字段。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrideId` | string | 已安装的覆盖 ID，之后在同一会话用 `override.remove` 移除。 |

## override.source {#source}

在指定源码行改写变量。Android 还支持提前返回。

```json
{"file":"./Cart.java","line":42,"values":{"count":0}}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `line` | 必填 | 源码行号，从 1 开始。 |
| `values` | 条件必填 | 变量名到固定值的映射。可改用 `value-js`。 |
| `value-js` | 可选 | 安装时调用无参函数，返回变量名到固定值或同步函数的映射。与 `values` 互斥。 |
| `early-return` | 条件必填 | 仅 Android，传入 JSON 文本。 |
| `early-return-js` | 可选 | Android 回调模块。命中并写入变量后调用函数，可用 `get` 读取局部值并计算提前返回值。与 `early-return` 互斥。 |
| `condition-js` | 可选 | 同步返回布尔值，例如 `export default ({ get }) => get("count") > 0`。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrideId` | string | 已安装的覆盖 ID，之后在同一会话用 `override.remove` 移除。 |

**iOS 写入限制**

只能修改局部变量，参数只读。选择变量初始化之后、使用之前的可执行行。实际可写的变量取决于构建时的优化设置。

- 支持数值和布尔值。
- 未优化的 Swift 构建还支持 `String`，以及字符串、整数、浮点数和布尔值的单层可选类型。用 `null` 表示 `nil`。
- 未优化的 Objective-C 构建还支持 `NSString`、`NSNumber`、`NSArray` 和 `NSDictionary`。传入对应的 JSON 值。用 `null` 表示 `nil`，集合中的 `null` 对应 `NSNull`。

**只修改 strong 引用的 Objective-C 对象变量。** MEU 按 strong 赋值，修改其他引用可能导致 App 崩溃。

## 查看与移除覆盖

### override.list {#list}

排查应用行为时，查看当前会话登记的覆盖和目标。

```json
{}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrides` | array | 当前会话的覆盖记录，每项含 overrideId、definition；移除失败后还可含 error。 |

### override.remove {#remove}

使用安装时保存的 ID 移除覆盖。

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `overrideId` | 必填 | 安装时返回的覆盖 ID，必须属于当前会话。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrideId` | string | 成功移除的覆盖 ID。 |
