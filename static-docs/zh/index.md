---
layout: home
title: 介绍
hero:
  name: Mobile Easy Use
  text: 操作和验证移动应用
  tagline: 用命令行或 AI Agent 连接运行中的 Android 和 iOS 应用。点击一个控件、查看界面状态，再把可重复验证的行为写成测试。
  actions:
    - theme: brand
      text: 用 CLI 建立会话
      link: /zh/cli/
    - theme: alt
      text: 为 Agent 配置 MCP
      link: /zh/mcp/
features:
  - title: SDK
    details: 在脚本中组合界面操作、运行时观察和临时覆盖。
    link: /zh/sdk/
  - title: Presets
    details: 将打开业务页面、等待内容出现等重复操作封装为项目自己的函数。
    link: /zh/presets/
  - title: Test
    details: 为应用编写 JavaScript 测试，运行用例并查看每条断言的结果。
    link: /zh/test/
---

## 开始之前

首次使用时，先按 [Android 与 iOS 应用集成](./intro/integration.md) 将 MEU 加入应用的调试构建，在设备或模拟器上安装后再建立会话。

本文档对应提供 `meu` 和 `mobile-easy-use` 两个命令的版本。在当前源码仓库根目录使用 Node.js 20 或更高版本安装：

```sh
npm ci
npm run build
npm link
meu --help
```

`meu` 供终端和脚本调用，`mobile-easy-use` 供 MCP 客户端启动。两种入口可以使用同一个应用会话。

了解一次点击如何到达应用，以及如何观察和临时改变运行结果，可阅读 [MEU 的工作原理](./intro/how-it-works.md)。
