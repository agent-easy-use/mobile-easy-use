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
