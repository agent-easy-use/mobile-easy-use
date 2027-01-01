# meu override

为开发版应用临时设置测试条件。安装操作返回覆盖 ID，验证完成后可在同一会话中移除。以下方法、类和源码位置请替换为项目中的实际定义。

在应用内脚本中使用这些能力，参见 [SDK · override](../../sdk/override/)。

## 常见调用

在 Android 上让 `getCount()` 临时返回 0，验证空购物车页面。请替换为你项目中的类名和方法名。

```sh
meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
```

返回示例

```json
{"overrideId":"ov-m5h2td00-a6k9rs-1"}
```

刷新购物车，检查是否显示空购物车页面。验证结束后，即使结果不符合预期，也要用实际返回的 ID 在同一会话中移除覆盖。

```sh
meu override remove ov-m5h2td00-a6k9rs-1
```

移除成功时返回 `{"ok":true}`。

## 覆盖能力

| 命令 | 作用 |
| --- | --- |
| [method](./method.md) | 临时替换方法返回值。 |
| [field](./field.md) | 设置 Android 静态字段。 |
| [source](./source.md) | 在指定源码行改写变量。Android 还支持提前返回。 |

## 查看与移除覆盖

如果忘记了 ID，可以在以下命令返回的 `overrides` 数组中找到目标，再用它的 `overrideId` 执行 `meu override remove`。

```sh
meu override list
```

## 会话与返回值

可用 `--session` 指定会话；恰有一个就绪会话时可以省略。

退出码非零时，读取 `error.code` 和 `error.message`。
