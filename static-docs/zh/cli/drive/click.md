# meu drive click

点击按钮或屏幕位置。

## 示例

```sh
meu drive click --target R.id.api_menu_input
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../../intro/element.md)。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.ok` | boolean | 操作成功时为 true。 |
| `result.action` | string | 本次手势类型 `click`。 |

Android 标识示例为 `R.id.search_button`，iOS 使用 accessibility identifier。目标也可为逐层查找路径，如 `["id::R.id.search_panel","text::Search"]`，或非负坐标 `{"x":180,"y":320}`。Android 的坐标单位为物理像素，iOS 为 points。命令行中用单引号包住 JSON 路径或坐标；标识本身是 `[search]` 时传 `--target '"[search]"'`。
