# Mobile Easy Use

[English](../README.md) · **简体中文** · [使用文档](https://agent-easy-use.github.io/mobile-easy-use/)

Mobile Easy Use（MEU）是 Android 和 iOS 的调试与测试工具。你可以在终端里操作自己的调试版 App，同时看到一次点击调用了哪些方法、传进了什么数据。也可以通过 MCP 让 Agent 操作同一个 App。

比如，点了「刷新」，列表还是空的。可以先用 `inspect` 观察刷新回调，再用 `drive` 点击按钮，看看回调收到了什么、页面上显示了什么。如果想专门检查空列表的样式，可以用 `override` 让数据源临时返回空列表，看完再移除覆盖。确认了页面应该怎样表现，这段操作就可以写成回归用例。

https://github.com/user-attachments/assets/e956fdbf-da6a-4608-a877-11a107f70760

## 在自己的 App 上试一下

准备一个能在设备或模拟器上安装的调试构建。按[双端接入指南](../static-docs/intro/integration.md)将 MEU 运行时加入 App，安装后建立连接。如果平时用编码 Agent，可以让它在 App 工程里用 [meu-integrate](../skills/meu-integrate/SKILL.md) 完成接入。

连上后，可以先点一个按钮，再看看页面上有哪些控件。下面以 Android 为例，把资源 ID 换成自己 App 里的值即可。iOS 对应使用控件的 `accessibilityIdentifier`。

```sh
meu drive click --target R.id.refresh
meu drive wait --target R.id.feed_ready --state visible
meu inspect ui tree --target R.id.feed_list
```

## 常用命令

先用 `meu session connect` 连接自己的 App，再用 `drive` 操作界面，进入要测试的页面。`inspect` 用于观测 App 的运行时信息：既可以查看当前界面，也可以在操作前开始观察，看看这次操作产生了哪些日志、执行了哪些代码。如果需要验证另一种结果，用 `override` 临时覆盖 App 的行为。

每一级命令都可以加 `--help` 查看帮助：`meu --help` → `meu inspect --help` → `meu inspect ui --help` → `meu inspect ui tree --help`。

下表以 Android 模拟器上的信息流 App 为例。请把设备、应用 ID、转发端点以及控件和方法名换成自己项目的值。

| 命令 | 作用 | 示例 |
| --- | --- | --- |
| `session connect` | 连接 App；如果已有对应会话，则复用它。 | `meu session connect --platform android --device emulator-5554 --app com.example.feed --endpoint 127.0.0.1:18484` |
| `drive click` | 点击指定控件。 | `meu drive click --target R.id.refresh` |
| `drive long-press` | 长按控件。 | `meu drive long-press --target R.id.feed_item` |
| `drive input` | 替换输入框里的文字。 | `meu drive input --target R.id.search_input --text 'MEU'` |
| `drive scroll` | 在列表内滑动。 | `meu drive scroll --target R.id.feed_list --direction up` |
| `drive wait` | 等到控件可见，再进行下一步。 | `meu drive wait --target R.id.feed_ready --state visible` |
| `inspect ui` · 状态检查 | 检查控件是否存在（`exists`）、可见（`visible`）、存在但不可见（`hidden`）、有焦点（`focused`）或可用（`enabled`）。 | `meu inspect ui visible --target R.id.refresh` |
| `inspect ui tree` | 查看指定控件及其子控件的层级。 | `meu inspect ui tree --target R.id.feed_list` |
| `inspect ui layout` | 读取控件的位置和尺寸。 | `meu inspect ui layout --target R.id.refresh` |
| `inspect ui screenshot` | 保存当前窗口的截图。 | `meu inspect ui screenshot` |
| `inspect log` | 观察指定标签的新日志。 | `meu inspect log --tag Feed` |
| `inspect method` | 观察指定方法的调用。 | `meu inspect method --class com.example.feed.Feed --method getItemCount --argument-types '[]'` |
| `inspect source` | 记录执行到指定源码行时的局部变量。 | `meu inspect source --file ./Feed.java --line 42 --capture '{"count":"count"}'` |
| `override method` | 临时让方法返回固定值。 | `meu override method --class com.example.feed.Feed --method getItemCount --argument-types '[]' --return 0` |
| `override field` | 临时修改 Android 静态字段。 | `meu override field --class com.example.feed.FeedSettings --field itemLimit --value 5` |
| `override source` | 每次执行到该行时，把局部变量 `count` 改为 0。 | `meu override source --file ./Feed.java --line 42 --values '{"count":0}'` |
| `test` | 在指定设备上运行目录中的测试用例。 | `meu test --dir ./tests --platform android --device emulator-5554 --app com.example.feed --endpoint 127.0.0.1:18484` |

验证完成后，用 `meu inspect stop <watchId>` 停止观察，用 `meu override remove <overrideId>` 移除覆盖。ID 来自创建观察或覆盖时的返回值。

## MCP 配置

如果你的 MCP 客户端使用 `mcpServers` 格式，添加以下配置后重新加载工具列表。请确保客户端能在 `PATH` 中找到 `mobile-easy-use`。

```json
{
  "mcpServers": {
    "meu": {
      "command": "mobile-easy-use"
    }
  }
}
```

## Agent Skills

这四份 Skill 分别指导编码 Agent 完成不同任务：

- [`meu-cli`](../skills/meu-cli/SKILL.md) — 让 Agent 直接在终端使用上面的 `meu` 命令操作 App，不需要配置 MCP。
- [`meu-presets`](../skills/meu-presets/SKILL.md) — 把项目里反复用到的操作（如打开信息流页面）写成 JavaScript 函数，供其他脚本和测试复用。
- [`meu-test`](../skills/meu-test/SKILL.md) — 编写测试脚本，执行操作并验证预期结果，再用 `meu test` 运行。
- [`meu-integrate`](../skills/meu-integrate/SKILL.md) — 指导 Agent 将 MEU 接入 Android 或 iOS 调试构建，并验证安装后的 App 可以运行脚本。

## 工作原理

CLI 和 MCP 共用本机的 MEU 服务，由它连接 App、管理会话。

- **Frida** 在 App 进程里运行 MEU SDK，让它能读取原生控件、观察方法的参数和返回值，也能临时覆盖方法行为。
- **InputManager** 负责 Android 的触摸和按键输入。比如点击按钮时，SDK 先找到按钮的位置，再通过 InputManager 发送触摸事件。
- **XCTest Runner** 负责 iOS 的手势和文字输入。它独立于目标 App 运行，接收 MEU 服务发来的操作请求。
- **JVMTI** 用于 Android 的源码行观测。Java 代码执行到指定行时，MEU 可以通过它读取当前栈帧中的局部变量。
- **LLDB** 在连接 iOS App 时协助加载运行时，也负责源码行调试，例如在指定行设置断点，命中时读取局部变量。

[详细原理](../static-docs/intro/how-it-works.md)

## 使用文档

[CLI 命令](../static-docs/cli/index.md) · [MCP 配置与工具](../static-docs/mcp/index.md) · [SDK 脚本编写](../sdk/javascript.md) · [复用常用操作](../static-docs/presets/index.md) · [编写和运行测试](../static-docs/test/index.md)
