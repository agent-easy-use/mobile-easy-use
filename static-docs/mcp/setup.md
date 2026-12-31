# Configure a client

For clients using `mcpServers`, add this configuration and reload tools. In a form, select stdio, enter `mobile-easy-use` as the command and leave arguments blank.

```json
{
  "mcpServers": {
    "meu": {
      "command": "mobile-easy-use"
    }
  }
}
```

The client exposes these tools: `session.connect`, `session.list`, `session.close`, `drive.click`, `drive.longPress`, `drive.input`, `drive.scroll`, `drive.wait`, `inspect.ui.state`, `inspect.ui.tree`, `inspect.ui.layout`, `inspect.ui.style`, `inspect.ui.screenshot`, `inspect.log`, `inspect.method`, `inspect.source`, `inspect.current`, `inspect.stop`, `override.method`, `override.field`, `override.source`, `override.list`, `override.remove`, and `exec`.
