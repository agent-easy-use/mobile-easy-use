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

### 1. Install the CLI

Install MEU with npm on your development machine using Node.js 20 or later.

```sh
npm install -g @agent-easy-use/mobile-easy-use
meu --help
```

### 2. Integrate MEU

Run the command for your platform, then [check and install the output](./intro/integration.md#check).

```sh
meu integrate app.apk
meu integrate MyApp.app
```

### 3. Connect to your app and capture its window

Replace `com.example.shop` with the ID of your installed app. With one available Android device, MEU selects it automatically.

```sh
meu session connect --platform android --app com.example.shop
```

```json
{"sessionId":"s-k7m2","reused":false}
```

Capture the window without specifying a control.

```sh
meu inspect ui screenshot
```

Open the image at `filePath` in the response. It should show the current window of your app.

## Next steps

- [Locate UI elements](./intro/element.md) to interact with controls by ID or lookup path.
- [Share the session with an AI agent](./mcp/shared-session.md) to keep debugging the same app.
- [Write a regression test](./test/write.md) to repeat actions and checks in JavaScript.
- [See how MEU works](./intro/how-it-works.md) to follow a tap from the terminal into your app.
