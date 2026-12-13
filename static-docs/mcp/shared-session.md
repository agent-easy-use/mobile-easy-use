# 使用已有会话

先用 [session.connect](./session.md#connect) 连接 Android ApiDemo，并停在首页。然后可以直接对 Agent 说：

> 列出 MEU 会话，选择 Android ApiDemo。点击输入示例入口，等待输入页可见，然后告诉我检查结果。保留这个会话。

对应的工具调用如下。已有多个会话时，在后三个调用的参数里加上 `session`，值取自第一步返回的 `sessionId`。

示例中的 `target` 使用 Android 资源名，其他写法见[元素定位](../intro/element.md)。

| 工具 | 参数 |
| --- | --- |
| session.list | `{}` |
| drive | `{"action":"click","target":"R.id.api_menu_input"}` |
| drive | `{"action":"wait","target":"R.id.api_input_root","state":"visible"}` |
| inspect | `{"action":"ui","operation":"visible","target":"R.id.api_input_root"}` |

需要断开时，将会话 ID 作为 `session` 参数传给 `session.close`。
