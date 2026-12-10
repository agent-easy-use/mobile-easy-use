# meu drive

在应用中执行手势、输入文字，或等待控件达到指定状态。下面以已连接的 Android ApiDemo 为例。

在应用内脚本中使用这些能力，参见 [SDK · drive](../../sdk/drive/)。

## 常见调用

点击按钮或屏幕位置。

```sh
meu drive click --target R.id.api_menu_input
```

## 二级子命令

| 命令 | 作用 |
| --- | --- |
| [click](./click.md) | 点击按钮或屏幕位置。 |
| [long-press](./long-press.md) | 长按控件或位置。 |
| [input](./input.md) | 向目标输入文本。 |
| [scroll](./scroll.md) | 在目标区域滑动。 |
| [wait](./wait.md) | 等待控件达到指定状态。 |

通用选项`--port` 选择后台，默认 48484。可用 `--session` 指定会话；恰有一个就绪会话时可以省略。

各子命令页的返回值指成功响应中的 `result`；失败时检查外层 `ok` 和 `error`。
