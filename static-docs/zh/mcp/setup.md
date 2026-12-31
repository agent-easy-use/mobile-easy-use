# 配置客户端

在使用 `mcpServers` 格式的客户端中添加以下配置，然后重新加载工具列表。如果客户端提供表单，选择 stdio，命令填写 `mobile-easy-use`，参数留空。

```json
{
  "mcpServers": {
    "meu": {
      "command": "mobile-easy-use"
    }
  }
}
```

客户端会看到以下工具：`session.connect`、`session.list`、`session.close`、`drive.click`、`drive.longPress`、`drive.input`、`drive.scroll`、`drive.wait`、`inspect.ui.state`、`inspect.ui.tree`、`inspect.ui.layout`、`inspect.ui.style`、`inspect.ui.screenshot`、`inspect.log`、`inspect.method`、`inspect.source`、`inspect.current`、`inspect.stop`、`override.method`、`override.field`、`override.source`、`override.list`、`override.remove` 和 `exec`。
