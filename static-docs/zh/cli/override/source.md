# meu override source

在指定源码行改写变量。Android 还支持提前返回。

## 示例

假设购物车在 `Cart.swift` 第 42 行使用已初始化的 `price`。将文件、行号和变量名换成你项目中的实际值。

```sh
meu override source --file ./Cart.swift --line 42 --values '{"price":40}'
```

命令返回一个 `overrideId`。下面的 ID 仅为示例。

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

拿到 ID 说明覆盖已注册。刷新购物车，确认价格是否变为 40。验证结束后，即使结果不符合预期，也要在同一会话用实际返回的 ID 移除覆盖。

```sh
meu override remove ov-m5h2td00-a6k9rs-1
```

移除后返回 `{"ok":true}`，后续执行不再改写价格。

## 参数

用 `--values` 或 `--value-js` 修改变量。Android 还支持提前返回，`--early-return` 和 `--early-return-js` 二选一。可以只提前返回，也可以先修改变量再返回。

表中的[回调模块](../exec.md#回调模块)可传同步函数的内联模块（如 `export default () => true`），也可传 `./hooks.js` 或 `./hooks.js#函数名`。

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--file` | 必填 | 当前构建对应的本机源码文件路径。 |
| `--line` | 必填 | 源码行号，从 1 开始。 |
| `--values` | 条件必填 | 变量名到固定值的映射。可改用 `value-js`。 |
| `--value-js` | 可选 | 安装时调用无参函数，返回变量名到固定值或同步函数的映射。与 `values` 互斥。 |
| `--early-return` | 条件必填 | 仅 Android，传入 JSON 文本。 |
| `--early-return-js` | 可选 | Android 回调模块。命中并写入变量后调用函数，可用 `get` 读取局部值并计算提前返回值。与 `early-return` 互斥。 |
| `--condition-js` | 可选 | 同步返回布尔值，例如 `export default ({ get }) => get("price") > 0`。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `overrideId` | string | 安装成功时为新覆盖的 ID。 |

**iOS 写入限制**

只能修改局部变量，参数只读。选择变量初始化之后、使用之前的可执行行。实际可写的变量取决于构建时的优化设置。

- 支持数值和布尔值。
- 未优化的 Swift 构建还支持 `String`，以及字符串、整数、浮点数和布尔值的单层可选类型。用 `null` 表示 `nil`。
- 未优化的 Objective-C 构建还支持 `NSString`、`NSNumber`、`NSArray` 和 `NSDictionary`。传入对应的 JSON 值。用 `null` 表示 `nil`，集合中的 `null` 对应 `NSNull`。

**只修改 strong 引用的 Objective-C 对象变量。** MEU 按 strong 赋值，修改其他引用可能导致 App 崩溃。
