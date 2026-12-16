# meu drive

在应用中执行手势、输入文字，或等待控件达到指定状态。首次使用请先通过 `meu session connect` 连接应用。

在应用内脚本中使用这些能力，参见 [SDK · drive](../../sdk/drive/)。

## 常见调用

打开搜索页，再等待目标页的搜索框可见。将示例标识替换为你的应用中的控件标识。

```sh
meu drive click --target R.id.open_search
meu drive wait --target R.id.search_field --state visible
```

## 二级子命令

| 命令 | 作用 |
| --- | --- |
| [click](./click.md) | 打开搜索页，再等待目标页的搜索框可见。将示例标识替换为你的应用中的控件标识。 |
| [long-press](./long-press.md) | 长按控件或位置。 |
| [input](./input.md) | 向目标输入文本。 |
| [scroll](./scroll.md) | 在目标区域滑动。 |
| [wait](./wait.md) | 等待控件达到指定状态。 |

通用选项`--port` 选择后台，默认 48484。可用 `--session` 指定会话；恰有一个就绪会话时可以省略。

各子命令页的返回值指成功响应中的 `result`；失败时检查外层 `ok` 和 `error`。
