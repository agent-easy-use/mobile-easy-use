---
layout: home
title: Introduction
hero:
  name: Mobile Easy Use
  text: Beyond UI control. Deep runtime exploration.
  tagline: MEU is a runtime exploration and test automation tool for Android and iOS. From your terminal, control the UI, trace method calls, and even read or change local variables at a specific line of code.
  actions:
    - theme: brand
      text: Get started
      link: '#quick-start'
    - theme: alt
      text: Connect an AI agent via MCP
      link: /mcp/setup
features:
  - title: Drive · Control the UI
    details: Tap Refresh, wait for the list to load, then scroll down. Replay the same steps a user takes.
    link: /cli/drive/
  - title: Inspect · Trace execution
    details: Still seeing an empty list after a refresh? Trace the loading method to check its arguments and see how many items it returned.
    link: /cli/inspect/
  - title: Override · Test a scenario
    details: Make the item count method return zero to check the empty state. Remove the override to restore the original method.
    link: /cli/override/
---

## Get started {#quick-start}

### 1. Integrate MEU

Follow the [Android and iOS integration guide](./intro/integration.md) to add MEU to a debug build, install it on a device or simulator, and configure the connection for your platform.

### 2. Install the CLI

Install MEU with npm on your development machine using Node.js 20 or later.

```sh
npm install -g @agent-easy-use/mobile-easy-use
meu --help
```

### 3. Connect to your app and capture its window

This example uses an Android emulator. Substitute your device ID, app ID, and forwarded port. You don't need a control ID to capture the window.

```sh
meu session connect --platform android \
  --device emulator-5554 \
  --app com.example.feed \
  --endpoint 127.0.0.1:18484

meu inspect ui screenshot
```

Open the image at `result.filePath` in the response. It should show the current window of your app.

## Next steps

- [Locate UI elements](./intro/element.md) to interact with controls by ID or lookup path.
- [Share the session with an AI agent](./mcp/shared-session.md) to keep debugging the same app.
- [Write a regression test](./test/write.md) to repeat actions and checks in JavaScript.
- [See how MEU works](./intro/how-it-works.md) to follow a tap from the terminal into your app.
