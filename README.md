# Mobile Easy Use

**English** · [简体中文](./docs/README.zh.md) · [Documentation](https://agent-easy-use.github.io/mobile-easy-use/)

**Beyond UI control. Deep runtime exploration.**

Mobile Easy Use (MEU) is a runtime exploration and test automation tool for Android and iOS. You can use MEU to control the UI, inspect object state, trace method calls, temporarily override return values, and even read or change local variables when execution reaches a specific line of code.

You can do most of this directly from the CLI or have an AI agent debug and test your app through MCP.

https://github.com/user-attachments/assets/e956fdbf-da6a-4608-a877-11a107f70760

## Try it with your app

### 1. Install the MEU CLI with npm

On your development machine, use Node.js 20 or later to run these commands.

```sh
npm install -g @agent-easy-use/mobile-easy-use
meu --help
```

### 2. Integrate MEU into your app

Run the command for your platform with your own build.

```sh
meu integrate app.apk       # Android
meu integrate MyApp.app     # iOS
```

[Check and install the output](https://agent-easy-use.github.io/mobile-easy-use/intro/integration.html#check) on your device. You can also ask your coding agent to handle integration with [`meu-integrate`](./skills/meu-integrate/SKILL.md).

### 3. Connect to your app, drive the UI, and inspect the result

In this Android example, you’ll connect to a feed app, tap **Refresh**, wait for the list to load, and inspect its view hierarchy. Replace the app ID and control IDs with your own.

```sh
meu session connect --platform android --app com.example.feed
meu drive click --target R.id.refresh
meu drive wait --target R.id.feed_ready --state visible
meu inspect ui tree --target R.id.feed_list
```

By default, `tree` keeps the response small by showing the hierarchy, identifiers and available text without `bounds`. If a row has `meuId` 12, run `meu inspect ui layout --target meuId::12` in the same session to measure that exact row. To compare rows, add `--space target` to the tree query above for each node’s position and size in pixels relative to the list.

> On both Android and iOS, MEU automatically selects the only available device for the platform specified by `--platform`. If several are available, use `--device` to choose one.

## Common commands

To see what an action logs or which methods it calls, start a watch with `meu inspect log` or `meu inspect method` before triggering the action with `meu drive`. To test a different outcome, use `meu override` to temporarily change the app’s behavior.

You can ask for help at any level: `meu --help` → `meu inspect --help` → `meu inspect ui --help` → `meu inspect ui tree --help`.

The examples below use Android. For iOS, run the command with `--help` (for example, `meu drive click --help`) and adjust the arguments as needed.

| Command | What it does | Example |
| --- | --- | --- |
| `session connect` | Open a session with your app, or reuse its existing session. | `meu session connect --platform android --app com.example.feed` |
| `drive click` | Tap a control. | `meu drive click --target R.id.refresh` |
| `drive long-press` | Press and hold a control. | `meu drive long-press --target R.id.feed_item` |
| `drive input` | Replace the text in an input field. | `meu drive input --target R.id.search_input --text 'MEU'` |
| `drive scroll` | Swipe within the feed list. | `meu drive scroll --target R.id.feed_list --direction up` |
| `drive wait` | Wait for a control to become visible before continuing. | `meu drive wait --target R.id.feed_ready --state visible` |
| `inspect ui` · state checks | Check whether a control exists (`exists`), is visible (`visible`), exists but is not visible (`hidden`), has focus (`focused`), or is enabled (`enabled`). | `meu inspect ui visible --target R.id.refresh` |
| `inspect ui tree` | Read the hierarchy. Specify `--space` to include node bounds. | `meu inspect ui tree --target R.id.feed_list --space target` |
| `inspect ui layout` | Read a control’s position and size. | `meu inspect ui layout --target R.id.refresh` |
| `inspect ui screenshot` | Save a screenshot of the current window. | `meu inspect ui screenshot` |
| `inspect log` | Watch new log messages with this tag. | `meu inspect log --tag Feed` |
| `inspect method` | Watch calls to a method. | `meu inspect method --class com.example.feed.Feed --method getItemCount --argument-types '[]'` |
| `inspect source` | Record a local variable when execution reaches a source line. | `meu inspect source --file ./Feed.java --line 42 --capture '{"count":"count"}'` |
| `override method` | Temporarily make a method return a fixed value. | `meu override method --class com.example.feed.Feed --method getItemCount --argument-types '[]' --return 0` |
| `override field` | Temporarily set an Android static field. | `meu override field --class com.example.feed.FeedSettings --field itemLimit --value 5` |
| `override source` | Set the local variable `count` to zero each time execution reaches this line. | `meu override source --file ./Feed.java --line 42 --values '{"count":0}'` |
| `test` | Run the test cases in a directory. | `meu test --dir ./tests --platform android --app com.example.feed` |

After checking the app, stop each watch with `meu inspect stop <watchId>` and remove each override with `meu override remove <overrideId>`. Use the IDs returned when you started them.

## MCP setup

If your MCP client uses `mcpServers`, add this entry and reload its tools. The `mobile-easy-use` command must be on the client’s `PATH`.

```json
{
  "mcpServers": {
    "meu": {
      "command": "mobile-easy-use"
    }
  }
}
```

## Agent skills

Each skill guides a coding agent through a specific task:

- [`meu-cli`](./skills/meu-cli/SKILL.md) — Use the `meu` commands above to operate the app from a terminal. No MCP setup is needed.
- [`meu-presets`](./skills/meu-presets/SKILL.md) — Turn repeated app actions, such as opening the feed, into JavaScript functions that other scripts and tests can reuse.
- [`meu-test`](./skills/meu-test/SKILL.md) — Write a test that performs an action and checks the result, then run it with `meu test`.
- [`meu-integrate`](./skills/meu-integrate/SKILL.md) — Add MEU to an Android or iOS debug build and verify that the installed app can run a script.

## How it works

The CLI and MCP share a local MEU service that connects to the app and manages the session.

- **Frida** runs the MEU SDK inside the app. The SDK can read native views, observe method arguments and results, and temporarily override behavior.
- **InputManager** delivers touch and key events on Android. For a tap, the SDK locates the view and InputManager delivers the touch at its screen coordinates.
- **XCTest** runs inside your iOS app and delivers gestures and text input. MEU starts the app under XCTest on the first connection.
- **JVMTI** lets MEU observe Java code on Android when it reaches a selected source line and read local variables from the current stack frame.
- **LLDB** helps load the runtime when connecting to an iOS app. It also handles source breakpoints and reads local variables when a breakpoint is hit.

[Architecture details](https://agent-easy-use.github.io/mobile-easy-use/intro/how-it-works.html)

## Documentation

[CLI](https://agent-easy-use.github.io/mobile-easy-use/cli/) · [MCP setup and tools](https://agent-easy-use.github.io/mobile-easy-use/mcp/) · [Scripting with the SDK](https://agent-easy-use.github.io/mobile-easy-use/sdk/) · [Reusable presets](https://agent-easy-use.github.io/mobile-easy-use/presets/) · [Writing and running tests](https://agent-easy-use.github.io/mobile-easy-use/test/)
