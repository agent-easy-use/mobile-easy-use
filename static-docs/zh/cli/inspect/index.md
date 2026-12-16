# meu inspect

读取当前 UI，或创建持续观察任务，记录之后发生的日志、方法调用和源码行命中。

在应用内脚本中使用这些能力，参见 [SDK · inspect](../../sdk/inspect/)。

## 常见调用

读取页面状态、结构、布局或图片。

```sh
meu inspect ui visible --target R.id.api_input_root
```

## 观察能力

| 命令 | 作用 |
| --- | --- |
| [ui](./ui.md) | 读取页面状态、结构、布局或图片。 |
| [log](./log.md) | 按标签收集后续日志。 |
| [method](./method.md) | 记录指定方法的调用。 |
| [source](./source.md) | 观察源码行命中及局部值。 |

## 读取记录与结束观察

`ui` 直接返回当前界面的检查结果。`log`、`method` 和 `source` 会持续采集，启动成功后由调用者保存 `result.watchId`。以日志为例，先启动观察，再在应用中触发要检查的行为。

```sh
watch_id=$(meu inspect log --tag MEU.ApiDemo | jq -er '.result.watchId')
# 在应用中触发会输出该标签日志的操作
meu inspect current "$watch_id"
meu inspect stop "$watch_id"
```

采集期间可以随时用 `current` 查看从启动至今的累计记录，读取后仍会继续采集。完成时直接调用 `stop` 即可取得最终快照并释放观察。两者的记录都在 `result.data` 中。

## 会话与返回值

通用选项 `--port` 选择后台，默认 48484。可用 `--session` 指定会话；恰有一个就绪会话时可以省略。

各子命令页的返回值指成功响应中的 `result`；失败时检查外层 `ok` 和 `error`。
