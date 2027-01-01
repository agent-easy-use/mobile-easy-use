# meu inspect

读取当前 UI，或创建持续观察任务，记录之后发生的日志、方法调用和源码行命中。

在应用内脚本中使用这些能力，参见 [SDK · inspect](../../sdk/inspect/)。

## 常见调用

读取页面状态、结构、布局、样式或截图。

```sh
meu inspect ui visible --target R.id.api_input_root
```

控件可见时返回 `{"visible":true}`。

## 观察能力

| 命令 | 作用 |
| --- | --- |
| [ui](./ui.md) | 读取页面状态、结构、布局、样式或截图。 |
| [log](./log.md) | 按标签收集后续日志。 |
| [method](./method.md) | 记录指定方法的调用。 |
| [source](./source.md) | 观察源码行命中及局部值。 |

## 读取记录与结束观察

先启动观察，再触发带有 `Checkout` 标签的日志。

```sh
meu inspect log --tag Checkout
```

返回示例

```json
{"watchId":"watch-m5h2td00-a6k9rs-1"}
```

在 App 中开始结算，再用实际返回的 ID 在同一会话中停止观察。

```sh
meu inspect stop watch-m5h2td00-a6k9rs-1
```

最终结果节选

```json
{"data":[{"tag":"Checkout","level":"d","message":"started"}]}
```

如需中途查看累计记录，在停止前用实际 ID 执行 `meu inspect current watch-m5h2td00-a6k9rs-1`。

## 会话与返回值

可用 `--session` 指定会话；恰有一个就绪会话时可以省略。

退出码非零时，读取 `error.code` 和 `error.message`。
