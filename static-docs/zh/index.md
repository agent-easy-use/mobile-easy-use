---
layout: home
title: 介绍
hero:
  name: Mobile Easy Use
  text: Beyond UI control. Deep runtime exploration.
  tagline: MEU 是一款面向 Android 和 iOS 的运行时探查与自动化测试工具。你可以在终端里操控界面、追踪方法调用，甚至在代码执行到指定行时查看和修改局部变量。
  actions:
    - theme: brand
      text: 快速上手
      link: '#quick-start'
    - theme: alt
      text: 通过 MCP 接入 AI Agent
      link: /zh/mcp/setup
features:
  - title: Drive · 操控界面
    details: 点击「刷新」，等待列表加载完成，再滑动到下一屏。用命令复现用户的操作。
    link: /zh/cli/drive/
  - title: Inspect · 追踪执行过程
    details: 刷新后列表还是空的？追踪加载方法，查看它收到了哪些参数、返回了多少条数据。
    link: /zh/cli/inspect/
  - title: Override · 模拟测试场景
    details: 临时让列表计数方法返回 0，检查空状态提示。验证后移除覆盖，恢复原来的方法。
    link: /zh/cli/override/
---

## 快速上手 {#quick-start}

### 1. 集成 MEU

按 [Android 与 iOS 集成指南](./intro/integration.md) 将 MEU 加入 App 的调试构建，安装到设备或模拟器上，并按平台配置好连接端口。

### 2. 安装 CLI

在开发机上使用 Node.js 20 或更高版本，通过 npm 安装 MEU。

```sh
npm install -g @agent-easy-use/mobile-easy-use
meu --help
```

### 3. 连接 App 并截取当前窗口

下面以 Android 模拟器为例。将设备 ID、应用 ID 和转发端口换成你的实际值。截图无需指定控件 ID。

```sh
meu session connect --platform android \
  --device emulator-5554 \
  --app com.example.feed \
  --endpoint 127.0.0.1:18484

meu inspect ui screenshot
```

打开返回结果中 `result.filePath` 指向的图片，确认它显示的是目标 App 的当前窗口。

## 接下来可以做什么

- [定位界面元素](./intro/element.md)，用控件 ID 或查找路径操作页面。
- [让 AI Agent 复用当前会话](./mcp/shared-session.md)，继续调试同一个 App。
- [编写回归测试](./test/write.md)，把重复的操作和检查写成 JavaScript 用例。
- [了解 MEU 的工作原理](./intro/how-it-works.md)，看看一次点击如何触发应用代码。
