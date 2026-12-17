# meu drive scroll

在目标区域滑动。

## 示例

```sh
meu drive scroll --target '{"x":180,"y":320}' --direction up
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../../intro/element.md)。 |
| `--direction` | 必填 | 手指滑动方向：up、down、left 或 right。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

成功时 `ok` 为 true，`result` 为 null。失败时从 `error` 读取错误码和原因。
