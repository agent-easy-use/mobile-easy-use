# meu session

连接已接入 MEU 的应用，并在后续调用中复用同一会话。

## 常见调用

查看当前后台有哪些应用会话，找到后续操作要使用的会话 ID。

```sh
meu session list
```

## 二级子命令

| 子命令 | 用途 |
| --- | --- |
| [connect](./connect.md) | 连接应用，或复用已有连接 |
| [list](./list.md) | 查看会话状态和 ID |
| [close](./close.md) | 关闭会话并释放资源 |

通用选项 `--port` 选择后台，默认 48484。

各子命令页的返回值指成功响应中的 `result`；失败时检查外层 `ok` 和 `error`。
