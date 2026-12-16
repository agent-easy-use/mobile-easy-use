# Mobile Easy Use

**English** · [简体中文](./docs/README.zh.md) · [Documentation (中文)](https://agent-easy-use.github.io/mobile-easy-use/)

Mobile Easy Use (MEU) is a debugging and testing tool for Android and iOS. You can operate a debug build from your terminal, see which methods ran, and inspect the data they received. An agent can work with the same running app through MCP.

Suppose you tap **Refresh** and the list stays empty. With `inspect`, you can watch the refresh callback. Tap the button with `drive` and check what the callback received and what appeared on screen. To try the empty state deliberately, use `override` to make the data source return an empty list, then remove the override when you’re done. Once you know what the screen should show, you can save that interaction as a regression test.

https://github.com/user-attachments/assets/e956fdbf-da6a-4608-a877-11a107f70760

## Try it with your app

Start with an app you can build and install on a device or simulator. Follow the [Android and iOS integration guide](./static-docs/intro/integration.md) to add the MEU runtime to your debug build and connect to it. If you use a coding agent, [meu-integrate](./skills/meu-integrate/SKILL.md) can do the setup in your app project.

With a session open, try tapping a control and reading the resulting screen. This Android example uses resource IDs from a hypothetical feed. Substitute IDs from your app. On iOS, use the controls’ accessibility identifiers.

```sh
meu drive click --target R.id.refresh
meu drive wait --target R.id.feed_ready --state visible
meu inspect ui tree --target R.id.feed_list
```

## Common commands

Start with `meu session connect` to connect to your app. Use `drive` to interact with the UI and reach the screen you want to test. Use `inspect` to observe the app at runtime: read the current UI, or start a watch before an action to see what it logs or which code runs. When you need to test a different outcome, use `override` to temporarily change the app’s behavior.

You can ask for help at any level: `meu --help` → `meu inspect --help` → `meu inspect ui --help` → `meu inspect ui tree --help`.

The examples below use an Android emulator and a sample feed app. Substitute your own device, app ID, forwarded endpoint, and app-specific names.

| Command | What it does | Example |
| --- | --- | --- |
| `session connect` | Open a session with your app, or reuse its existing session. | `meu session connect --platform android --device emulator-5554 --app com.example.feed --endpoint 127.0.0.1:18484` |
| `drive click` | Tap a control. | `meu drive click --target R.id.refresh` |
| `drive long-press` | Press and hold a control. | `meu drive long-press --target R.id.feed_item` |
| `drive input` | Replace the text in an input field. | `meu drive input --target R.id.search_input --text 'MEU'` |
| `drive scroll` | Swipe within the feed list. | `meu drive scroll --target R.id.feed_list --direction up` |
| `drive wait` | Wait for a control to become visible before continuing. | `meu drive wait --target R.id.feed_ready --state visible` |
| `inspect ui` · state checks | Check whether a control exists (`exists`), is visible (`visible`), exists but is not visible (`hidden`), has focus (`focused`), or is enabled (`enabled`). | `meu inspect ui visible --target R.id.refresh` |
| `inspect ui tree` | Read the view hierarchy rooted at a control. | `meu inspect ui tree --target R.id.feed_list` |
| `inspect ui layout` | Read a control’s position and size. | `meu inspect ui layout --target R.id.refresh` |
| `inspect ui screenshot` | Save a screenshot of the current window. | `meu inspect ui screenshot` |
| `inspect log` | Watch new log messages with this tag. | `meu inspect log --tag Feed` |
| `inspect method` | Watch calls to a method. | `meu inspect method --class com.example.feed.Feed --method getItemCount --argument-types '[]'` |
| `inspect source` | Record a local variable when execution reaches a source line. | `meu inspect source --file ./Feed.java --line 42 --capture '{"count":"count"}'` |
| `override method` | Temporarily make a method return a fixed value. | `meu override method --class com.example.feed.Feed --method getItemCount --argument-types '[]' --return 0` |
| `override field` | Temporarily set an Android static field. | `meu override field --class com.example.feed.FeedSettings --field itemLimit --value 5` |
| `override source` | Set the local variable `count` to zero each time execution reaches this line. | `meu override source --file ./Feed.java --line 42 --values '{"count":0}'` |
| `test` | Run the test cases in a directory on the specified device. | `meu test --dir ./tests --platform android --device emulator-5554 --app com.example.feed --endpoint 127.0.0.1:18484` |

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

[Architecture details](./static-docs/intro/how-it-works.md)

## Documentation

[CLI](./static-docs/cli/index.md) · [MCP setup and tools](./static-docs/mcp/index.md) · [Scripting with the SDK](./sdk/javascript.md) · [Reusable presets](./static-docs/presets/index.md) · [Writing and running tests](./static-docs/test/index.md)
