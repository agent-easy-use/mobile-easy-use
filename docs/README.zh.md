# Mobile Easy Use

[English](../README.md) · **简体中文** · [使用文档](https://agent-easy-use.github.io/mobile-easy-use/zh/)

**Beyond UI control. Deep runtime exploration.**

Mobile Easy Use（MEU）是一款面向 Android 和 iOS 的运行时探查与自动化测试工具。你可以用 MEU 操控界面、查看对象状态、追踪方法调用、临时改写返回值，甚至在代码执行到指定行时查看和修改局部变量。

你可以通过 CLI 完成大部分操作，也可以让 AI Agent 通过 MCP 调试和测试你的 App。

https://github.com/user-attachments/assets/e956fdbf-da6a-4608-a877-11a107f70760

## 在自己的 App 上试一下

### 1. 在 App 中集成 MEU

按照 [Android 和 iOS 集成指南](https://agent-easy-use.github.io/mobile-easy-use/zh/intro/integration.html) 将 MEU 加入调试构建，并把该构建安装到设备上。也可以让编码 Agent 使用 [`meu-integrate`](../skills/meu-integrate/SKILL.md) 完成接入。

### 2. 通过 npm 安装 MEU CLI

在开发机上使用 Node.js 20 或更高版本，运行以下命令。

```sh
npm install -g @agent-easy-use/mobile-easy-use
meu --help
```

### 3. 连接 App、操作界面并查看结果

下面以 Android 模拟器为例。按集成指南配置好端口转发后，用 `meu session connect` 连接 App，用 `meu drive` 点击「刷新」并等待列表就绪，再用 `meu inspect` 查看列表的视图树。请替换示例中的设备 ID、应用 ID、转发端点和控件 ID。

```sh
meu session connect --platform android --device emulator-5554 --app com.example.feed --endpoint 127.0.0.1:18484
meu drive click --target R.id.refresh
meu drive wait --target R.id.feed_ready --state visible
meu inspect ui tree --target R.id.feed_list
```

## 常用命令

要查看一次操作产生了哪些日志或调用了哪些方法，先用 `meu inspect log` 或 `meu inspect method` 开始监听，再用 `meu drive` 触发操作。要测试不同的结果，可以用 `meu override` 临时改变 App 的行为。

每一级命令都可以加 `--help` 查看帮助：`meu --help` → `meu inspect --help` → `meu inspect ui --help` → `meu inspect ui tree --help`。

下表以 Android 为例。使用 iOS 时，可在相应命令后加 `--help`（如 `meu drive click --help`），根据提示调整参数。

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

[详细原理](https://agent-easy-use.github.io/mobile-easy-use/zh/intro/how-it-works.html)

## 使用文档

[CLI 命令](https://agent-easy-use.github.io/mobile-easy-use/zh/cli/) · [MCP 配置与工具](https://agent-easy-use.github.io/mobile-easy-use/zh/mcp/) · [SDK 脚本编写](https://agent-easy-use.github.io/mobile-easy-use/zh/sdk/) · [复用常用操作](https://agent-easy-use.github.io/mobile-easy-use/zh/presets/) · [编写和运行测试](https://agent-easy-use.github.io/mobile-easy-use/zh/test/)
