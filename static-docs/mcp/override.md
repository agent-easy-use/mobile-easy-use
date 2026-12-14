# override

为开发版应用临时设置测试条件。安装操作返回覆盖 ID，验证完成后可在同一会话中移除。以下方法、类和源码位置请替换为项目中的实际定义。

从旧版迁移时，将工具名 `override` 和参数 `"action":"method"` 改为工具名 `override.method`，并移除 `action` 参数。其余四个工具同理。

在应用内脚本中使用这些能力，参见 [SDK · override](../sdk/override/)。

## 常见调用

调用 `override.method` 临时替换方法返回值。

```json
{"class":"com.example.Cart","method":"getCount","argument-types":[],"return":0}
```

保存安装响应的 `structuredContent.overrideId`，验证后将该 ID 传给同一会话的 `override.remove`。

## 覆盖能力

[override.method](#method) · [override.field](#field) · [override.source](#source)

所有工具可传整数 `port` 选择后台。可用 `session` 指定会话；恰有一个就绪会话时可以省略。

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
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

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
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrideId` | string | 已安装的覆盖 ID，之后在同一会话用 `override.remove` 移除。 |

## override.source {#source}

在指定源码行改写变量或提前返回。

```json
{"file":"./Cart.java","line":42,"values":{"count":0}}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `line` | 必填 | 源码行号，从 1 开始。 |
| `values` | 条件必填 | Android 传变量名到固定值的映射，iOS 传变量名到 LLDB 表达式的映射；写入变量与提前返回至少选一项。 |
| `value-js` | 可选 | Android 回调模块。安装时调用一次无参函数取得变量映射，与 `values` 互斥。 |
| `early-return` | 条件必填 | 提前返回值：Android 接收 JSON 文本，iOS 接收原生表达式。 |
| `early-return-js` | 可选 | Android 回调模块。命中并写入变量后调用函数，可用 `get` 读取局部值并计算提前返回值。与 `early-return` 互斥。 |
| `condition` | 可选 | Android 传回调模块，例如 `export default ({ get }) => get("count") > 0`。iOS 传 LLDB 表达式，例如 `count > 0`。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrideId` | string | 已安装的覆盖 ID，之后在同一会话用 `override.remove` 移除。 |

`early-return` 两端均接收文本。Android 按 JSON 文本解析，iOS 在当前栈帧求原生表达式的值。条件在 Android 上使用同步 JS 谓词，在 iOS 上使用原生表达式。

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
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrides` | array | 当前会话的覆盖记录，每项含 overrideId、definition；移除失败后还可含 error。 |

### override.remove {#remove}

使用安装时保存的 ID 移除覆盖。

```json
{"overrideId":"OVERRIDE_ID"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `overrideId` | 必填 | 安装时返回的覆盖 ID，必须属于当前会话。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.overrideId` | string | 成功移除的覆盖 ID。 |
