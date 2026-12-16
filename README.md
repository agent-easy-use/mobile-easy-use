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
