# Mobile Easy Use

**English** · [简体中文](./docs/README.zh.md) · [Documentation](https://agent-easy-use.github.io/mobile-easy-use/)

**Beyond UI control. Deep runtime exploration.**

Mobile Easy Use (MEU) is a runtime exploration and test automation tool for Android and iOS. You can use MEU to control the UI, inspect object state, trace method calls, temporarily override return values, and even read or change local variables when execution reaches a specific line of code.

You can do most of this directly from the CLI or have an AI agent debug and test your app through MCP.

https://github.com/user-attachments/assets/e956fdbf-da6a-4608-a877-11a107f70760

## Try it with your app

### 1. Integrate MEU into your app

Follow the [Android and iOS integration guide](https://agent-easy-use.github.io/mobile-easy-use/intro/integration.html) to add MEU to a debug build and install it on your device. You can also ask your coding agent to use [`meu-integrate`](./skills/meu-integrate/SKILL.md) for this step.

### 2. Install the MEU CLI with npm

On your development machine, use Node.js 20 or later to run these commands.

```sh
npm install -g @agent-easy-use/mobile-easy-use
meu --help
```

### 3. Connect to your app, drive the UI, and inspect the result

Connect to your app, tap **Refresh**, wait for the list to load, then inspect its view hierarchy. Replace the sample device, app, endpoint, and control IDs with your own.

<details>
<summary><strong>Android emulator</strong></summary>

Set up port forwarding as described in the integration guide. Use Android resource IDs for `--target`.

```sh
meu session connect --platform android --device emulator-5554 \
  --app com.example.feed --endpoint 127.0.0.1:18484
meu drive click --target R.id.refresh
meu drive wait --target R.id.feed_ready --state visible
meu inspect ui tree --target R.id.feed_list
```

</details>

<details>
<summary><strong>iOS Simulator</strong></summary>

Replace `YOUR_SIMULATOR_UDID` with the UDID from `xcrun simctl list devices booted`. Use each view’s `accessibilityIdentifier` for `--target`.

```sh
meu session connect --platform ios --device "YOUR_SIMULATOR_UDID" \
  --app com.example.feed --endpoint 127.0.0.1:8484
meu drive click --target refresh
meu drive wait --target feed_ready --state visible
meu inspect ui tree --target feed_list
```

</details>

## Common commands

To see what an action logs or which methods it calls, start a watch with `meu inspect log` or `meu inspect method` before triggering the action with `meu drive`. To test a different outcome, use `meu override` to temporarily change the app’s behavior.

You can ask for help at any level: `meu --help` → `meu inspect --help` → `meu inspect ui --help` → `meu inspect ui tree --help`.

| Command | What it does |
| --- | --- |
| `session connect` | Open a session with your app, or reuse its existing session. |
| `drive click` | Tap a control. |
| `drive long-press` | Press and hold a control. |
| `drive input` | Replace the text in an input field. |
| `drive scroll` | Swipe within the feed list. |
| `drive wait` | Wait for a control to become visible before continuing. |
| `inspect ui` · state checks | Check a control’s state with `exists`, `visible`, `hidden`, `focused`, or `enabled`. |
| `inspect ui tree` | Read the view hierarchy rooted at a control. |
| `inspect ui layout` | Read a control’s position and size. |
| `inspect ui screenshot` | Save a screenshot of the current window. |
| `inspect log` | Watch new log messages with this tag. |
| `inspect method` | Watch calls to a method. |
| `inspect source` | Record a local variable when execution reaches a source line. |
| `override method` | Temporarily make a method return a fixed value. |
| `override field` | Temporarily set a static field (Android only). |
| `override source` | Set the local variable `count` to zero each time execution reaches this line. |
| `test` | Run the test cases in a directory on the specified device. |

The four gestures below each accept a [control ID, lookup path, or screen coordinates](./static-docs/intro/element.md) as `--target`. In the input examples, each path step narrows the search to the matched view and its descendants. Run each command separately.

<details>
<summary><strong>Android examples</strong></summary>

Set up port forwarding as described in the integration guide. Android coordinates are in physical pixels.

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
<summary><strong>iOS examples</strong></summary>

Replace `YOUR_SIMULATOR_UDID` with the UDID from `xcrun simctl list devices booted`. iOS coordinates are in points.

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
- **XCTest Runner** performs gestures and text input on iOS. It runs separately from the app and receives input requests from the MEU service.
- **JVMTI** lets MEU observe Java code on Android when it reaches a selected source line and read local variables from the current stack frame.
- **LLDB** helps load the runtime when connecting to an iOS app. It also handles source breakpoints and reads local variables when a breakpoint is hit.

[Architecture details](https://agent-easy-use.github.io/mobile-easy-use/intro/how-it-works.html)

## Documentation

[CLI](https://agent-easy-use.github.io/mobile-easy-use/cli/) · [MCP setup and tools](https://agent-easy-use.github.io/mobile-easy-use/mcp/) · [Scripting with the SDK](https://agent-easy-use.github.io/mobile-easy-use/sdk/) · [Reusable presets](https://agent-easy-use.github.io/mobile-easy-use/presets/) · [Writing and running tests](https://agent-easy-use.github.io/mobile-easy-use/test/)
