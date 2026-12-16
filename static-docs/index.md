---
layout: home
title: Introduction
hero:
  name: Mobile Easy Use
  text: Debug and test mobile apps
  tagline: Connect to a running Android or iOS app from your terminal or with an AI agent. Tap a control, inspect the result, and turn repeatable checks into tests.
  actions:
    - theme: brand
      text: Connect with the CLI
      link: /cli/
    - theme: alt
      text: Set up MCP for agents
      link: /mcp/
features:
  - title: SDK
    details: Combine UI actions, runtime inspection, and temporary overrides in a script.
    link: /sdk/
  - title: Presets
    details: Turn repeated steps like opening a screen and waiting for content into reusable project functions.
    link: /presets/
  - title: Test
    details: Write JavaScript tests, run them against your app, and review each assertion.
    link: /test/
---

## Before you start

Follow the [Android and iOS integration guide](./intro/integration.md) to add MEU to a debug build. Install it on a device or simulator before connecting.

This guide covers the release with both `meu` and `mobile-easy-use`. To install from source, run these commands at the repository root with Node.js 20 or later.

```sh
npm ci
npm run build
npm link
meu --help
```

Use `meu` in terminals and scripts. MCP clients launch `mobile-easy-use`. Both can share one app session.

See [How MEU works](./intro/how-it-works.md) to follow a tap through the app and learn how to inspect or temporarily change the result.
