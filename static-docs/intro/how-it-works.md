# How MEU works

MEU runs the SDK inside the app using **Frida**. The SDK reads native controls and watches or replaces method calls. **InputManager and XCTest** deliver input.

![MEU architecture showing shared CLI and MCP sessions, native access, input, and source debugging on Android and iOS.](./images/meu-architecture.svg)

## Frida delivers commands to the app

For `inspect ui visible`, the CLI sends a target ID to the local service. The service selects the app session and invokes the SDK via Frida RPC. The SDK locates the Android View or iOS UIView and returns its visibility through the same channels. MCP can check the same screen through the shared service and session. See [Locating elements](./element.md).

Method-level `inspect` and `override` follow the same path. When a cart calls `getCount()`, a watch records the original call and result. A fixed override supplies the specified value for matching calls. Frida’s Java and Objective-C bridges provide method access. See [Inspect methods](../cli/inspect/method.md) and [Override methods](../cli/override/method.md).

## InputManager and XCTest deliver input

To test an empty cart, temporarily make `getCount()` return 0 and tap Refresh. On both platforms, the MEU SDK [locates the button](./element.md) inside the app.

- **Android** — The SDK sends touch events through InputManager. Android delivers them to the target view.
- **iOS** — The SDK calls XCTest directly inside the app to perform gestures and enter text.

A successful tap confirms input delivery. The refresh may still be running. Use `drive wait` to poll for the empty state before reading the screen. See [drive](../cli/drive/).

## Reading and changing locals at a source line

To see the intermediate value of `count` during refresh, use `inspect source` with a file and line number. Each hit captures variables from the active frame. Use `override source` to change locals. Android also supports early return.

| Platform | How source requests work |
| --- | --- |
| Android | The SDK calls an in-app native debugger that maps source lines to execution locations via ART’s JVMTI interface and accesses Java frames on breakpoint hits. |
| iOS | MEU uses Xcode tools to locate instructions and variables in local build artifacts or a matching dSYM. Frida reads or writes locals when the instruction runs. |

The iOS loader uses LLDB during connection and detaches before observation begins. See [Watch source lines](../cli/inspect/source.md) and [Override source lines](../cli/override/source.md).

Watches and overrides belong to their original session. Stop watches with `watchId` and remove overrides with `overrideId`. Existing screens update through the app’s normal refresh cycle.
