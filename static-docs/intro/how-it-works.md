# How MEU works

MEU runs the SDK inside the app using **Frida**. The SDK reads native controls and watches or replaces method calls. **InputManager and XCTest** deliver input, while **JVMTI and LLDB** read and change locals at specific source lines.

![MEU architecture showing shared CLI and MCP sessions, native access, input, and source debugging on Android and iOS.](./images/meu-architecture.svg)

## Frida delivers commands to the app

For `inspect ui visible`, the CLI sends a target ID to the local service. The service selects the app session and invokes the SDK via Frida RPC. The SDK locates the Android View or iOS UIView and returns its visibility through the same channels. MCP can check the same screen through the shared service and session. See [Locating elements](./element.md).

Method-level `inspect` and `override` follow the same path. When a cart calls `getCount()`, a watch records the original call and result. A fixed override supplies the specified value for matching calls. Frida’s Java and Objective-C bridges provide method access. See [Inspect methods](../cli/inspect/method.md) and [Override methods](../cli/override/method.md).

## InputManager and XCTest deliver input

To test an empty cart, temporarily make `getCount()` return 0 and tap Refresh. The SDK [locates the button](./element.md) inside the app on both platforms. Input delivery differs by platform.

- **Android** sends down and up events through InputManager. Android dispatches the touch to the target View.
- **iOS** locates the button and computes screen coordinates on the main queue. The service forwards the request to a separate XCTest Runner on the device.

A successful tap confirms input delivery. The refresh may still be running. Use `drive wait` to poll for the empty state before reading the screen. See [drive](../cli/drive/).

## JVMTI and LLDB inspect execution at a source line

To see the intermediate value of `count` during refresh, use `inspect source` with a file and line number. Each hit captures variables from the active frame. With `override source` you can change locals or return early.

| Platform | How source requests work |
| --- | --- |
| Android | The SDK calls an in-app native debugger that maps source lines to execution locations via ART’s JVMTI interface and accesses Java frames on breakpoint hits. |
| iOS | The SDK contacts the host MEU debugging service. LLDB sets a source breakpoint in the app and reads variables or evaluates expressions in the matching frame. |

The iOS loader also uses LLDB to prepare the runtime during connection. After setup, Frida handles regular UI checks. Only source debugging uses the breakpoint path above. See [Watch source lines](../cli/inspect/source.md) and [Override source lines](../cli/override/source.md).

Watches and overrides belong to their original session. Stop watches with `watchId` and remove overrides with `overrideId`. Existing screens update through the app’s normal refresh cycle.
