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

连接 App，点击「刷新」，等待列表加载完成后查看视图树。请按实际情况替换设备 ID、应用 ID、连接端点和控件 ID。

<details>
<summary><strong>Android 模拟器</strong></summary>

按集成指南配置端口转发。`--target` 使用 Android 资源 ID。

```sh
meu session connect --platform android --device emulator-5554 \
  --app com.example.feed --endpoint 127.0.0.1:18484
meu drive click --target R.id.refresh
meu drive wait --target R.id.feed_ready --state visible
meu inspect ui tree --target R.id.feed_list
```

</details>

<details>
<summary><strong>iOS 模拟器</strong></summary>

运行 `xcrun simctl list devices booted` 获取模拟器 UDID，替换 `YOUR_SIMULATOR_UDID`。`--target` 使用控件的 `accessibilityIdentifier`。

```sh
meu session connect --platform ios --device "YOUR_SIMULATOR_UDID" \
  --app com.example.feed --endpoint 127.0.0.1:8484
meu drive click --target refresh
meu drive wait --target feed_ready --state visible
meu inspect ui tree --target feed_list
```

</details>

## 常用命令

要查看一次操作产生了哪些日志或调用了哪些方法，先用 `meu inspect log` 或 `meu inspect method` 开始监听，再用 `meu drive` 触发操作。要测试不同的结果，可以用 `meu override` 临时改变 App 的行为。

每一级命令都可以加 `--help` 查看帮助：`meu --help` → `meu inspect --help` → `meu inspect ui --help` → `meu inspect ui tree --help`。

| 命令 | 作用 |
| --- | --- |
| `session connect` | 连接 App；如果已有对应会话，则复用它。 |
| `drive click` | 点击指定控件。 |
| `drive long-press` | 长按控件。 |
| `drive input` | 替换输入框里的文字。 |
| `drive scroll` | 在列表内滑动。 |
| `drive wait` | 等到控件可见，再进行下一步。 |
| `inspect ui` · 状态检查 | 检查控件状态（`exists`、`visible`、`hidden`、`focused`、`enabled`）。 |
| `inspect ui tree` | 查看指定控件及其子控件的层级。 |
| `inspect ui layout` | 读取控件的位置和尺寸。 |
| `inspect ui screenshot` | 保存当前窗口的截图。 |
| `inspect log` | 观察指定标签的新日志。 |
| `inspect method` | 观察指定方法的调用。 |
| `inspect source` | 记录执行到指定源码行时的局部变量。 |
| `override method` | 临时让方法返回固定值。 |
| `override field` | 临时修改 静态字段（仅 Android）。 |
| `override source` | 每次执行到该行时，把局部变量 `count` 改为 0。 |
| `test` | 在指定设备上运行目录中的测试用例。 |

点击、长按、输入和滑动都支持用[控件 ID、查找路径或屏幕坐标](../static-docs/zh/intro/element.md)指定 `--target`。输入示例中的路径由外向内查找，每一步都在上一步匹配的控件及其子控件中继续查找。请按需逐条执行。

<details>
<summary><strong>Android 示例</strong></summary>

按集成指南配置端口转发。Android 坐标单位为物理像素（px）。

```sh
# Session
meu session connect --platform android --device emulator-5554 \
  --app com.example.feed --endpoint 127.0.0.1:18484

# Drive
meu drive click --target R.id.refresh
meu drive long-press --target '["text::More"]'
meu drive input --target '[
  "id::R.id.search_panel",
  "tag::search_box",
  "class::android.widget.EditText"
]' --text 'MEU'
meu drive scroll --target '{"x":540,"y":900}' --direction up
meu drive wait --target R.id.feed_ready --state visible

# Inspect
meu inspect ui visible --target R.id.refresh
meu inspect ui tree --target R.id.feed_list
meu inspect ui layout --target R.id.refresh
meu inspect ui screenshot
meu inspect log --tag Feed
meu inspect method --class com.example.feed.Feed --method getItemCount \
  --argument-types '[]'
meu inspect source --file ./Feed.java --line 42 --capture '{"count":"count"}'

# Override
meu override method --class com.example.feed.Feed --method getItemCount \
  --argument-types '[]' --return 0
meu override field --class com.example.feed.FeedSettings --field itemLimit --value 5
meu override source --file ./Feed.java --line 42 --values '{"count":0}'

# Test
meu test --dir ./tests --platform android --device emulator-5554 \
  --app com.example.feed --endpoint 127.0.0.1:18484
```

</details>

<details>
<summary><strong>iOS 示例</strong></summary>

运行 `xcrun simctl list devices booted` 获取模拟器 UDID，替换 `YOUR_SIMULATOR_UDID`。iOS 坐标单位为点（pt）。

```sh
# Session
meu session connect --platform ios --device "YOUR_SIMULATOR_UDID" \
  --app com.example.feed --endpoint 127.0.0.1:8484

# Drive
meu drive click --target refresh
meu drive long-press --target '["label::More"]'
meu drive input --target '[
  "identifier::search_panel",
  "label::Search",
  "class::UITextField"
]' --text 'MEU'
meu drive scroll --target '{"x":180,"y":320}' --direction up
meu drive wait --target feed_ready --state visible

# Inspect
meu inspect ui visible --target refresh
meu inspect ui tree --target feed_list
meu inspect ui layout --target refresh
meu inspect ui screenshot
meu inspect log --tag Feed
meu inspect method --class Feed --selector='- itemCount'
meu inspect source --file ./Feed.m --line 42 --capture '{"count":"count"}'

# Override
meu override method --class Feed --selector='- itemCount' --return 0
meu override source --file ./Feed.m --line 42 --values '{"count":0}'

# Test
meu test --dir ./tests --platform ios --device "YOUR_SIMULATOR_UDID" \
  --app com.example.feed --endpoint 127.0.0.1:8484
```

</details>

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
