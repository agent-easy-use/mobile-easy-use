# meu drive input

向目标输入文本。

## 示例

```sh
meu drive input --target R.id.search_input --text 'Mobile Easy Use'
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--target` | 必填 | 控件标识、逐层查找路径或屏幕坐标。参见[元素定位](../../intro/element.md)。 |
| `--text` | 必填 | 要输入的文本。输入前会清空旧内容，传空字符串可清空输入框。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.ok` | boolean | 操作成功时为 true。 |
| `result.action` | string | 本次手势类型 `input`。 |
| `result.textLength` | number | 输入文本的长度。 |
