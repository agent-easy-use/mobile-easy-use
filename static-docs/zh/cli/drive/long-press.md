# meu drive long-press

长按控件或位置。

## 示例

```sh
meu drive long-press --target '{"x":180,"y":320}'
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
| `result.action` | string | 本次手势类型 `longPress`。 |
