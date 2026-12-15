# meu override

为开发版应用临时设置测试条件。安装操作返回覆盖 ID，验证完成后可在同一会话中移除。以下方法、类和源码位置请替换为项目中的实际定义。

在应用内脚本中使用这些能力，参见 [SDK · override](../../sdk/override/)。

## 常见调用

临时替换方法返回值。

```sh
meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0
```

## 覆盖能力

| 命令 | 作用 |
| --- | --- |
| [method](./method.md) | 临时替换方法返回值。 |
| [field](./field.md) | 设置 Android 静态字段。 |
| [source](./source.md) | 在指定源码行改写变量或提前返回。 |

## 查看与移除覆盖

安装覆盖后，调用者保存 `result.overrideId`。排查应用行为时，`meu override list` 会列出当前会话登记的覆盖及目标。

```sh
override_id=$(meu override method --class com.example.Cart --method getCount --argument-types '[]' --return 0 | jq -er '.result.overrideId')
# 在应用中验证商品数量为零时的表现
meu override remove "$override_id"
```

验证完成后，在创建覆盖的会话中用 `remove` 移除该项。成功响应中的 `result.overrideId` 是已移除的覆盖 ID。

## 会话与返回值

通用选项 `--port` 选择后台，默认 48484。可用 `--session` 指定会话；恰有一个就绪会话时可以省略。

各子命令页的返回值指成功响应中的 `result`；失败时检查外层 `ok` 和 `error`。
