# iOS event input backend

The App hosts XCTest and one MEU Runtime. A single SDK script resolves UIKit
targets and submits native XCTest events through `events.js`. The public entry
points are `drive.click`, `drive.longPress`, `drive.scroll` and `drive.input`.

- Input fails immediately with `TARGET_INACTIVE` while UIKit is inactive.
  Retry once the app is active.
- Tap and long press encode down/up offsets in one `XCPointerEventPath`.
- Scroll encodes down, a 50 ms hold, a 300 ms move, and up in one record. Direction
  means finger direction. Completion does not wait for scrolling inertia.
- After the focus tap, the App verifies the first responder and uses UITextInput
  to select and check the full document range. A synthesized Command-A may
  complete without selecting the text. XCUIApplication.typeKey can also block a
  hosted test waiting for its own App to idle. The SDK synthesizes Delete,
  then the App verifies the editor is empty and still focused before typing.
  Typing uses a text record at 30 characters per second.
- Records use interface orientation, not physical device orientation. Coordinates
  are points in the main screen's current coordinate space, not pixels.
- The SDK resolves all targets in the App. Identifier/path targets use `ui.find`'s
  first-match UIView query (each step includes its root; no ambiguity check or
  backtracking). Lookup, clipping ancestors/window/screen bounds and UIKit hit-testing
  happen in one App main-queue turn. Input requires a foreground `UIWindowScene` on
  the main screen. Raw coordinates use its key window.
- For UIView-resolving targets, the actual touch-down point is hit-tested across
  `UIApplication.windows` in front-to-back order, restricted to the target scene.
  Equal-level windows retain UIKit's ordering; hidden/non-interactive/pass-through
  windows are skipped. The first hit must be the target or its descendant. Raw
  coordinates do not require a target hit. This is an App-window precheck, not a
  guarantee against other processes' system UI or changes after resolution.
- `TOUCH_TARGET_MISMATCH` reports the target, screen point, actual hit view and
  whether the hit is in another App window. `NO_TOUCH_RECEIVER` means no view in
  the target scene receives that point. Both fail before any event dispatch.
- The SDK computes scroll endpoints and checks foreground state, orientation
  and deadline immediately before each submission. It uses no XCTest element queries.
- Virtual AX elements without a UIView are not addressable by identifier/path.
  Known coordinates remain usable. Coordinates are not continuously updated if the
  target moves after lookup; event completion does not prove the intended target received it.
- No OS major-version allowlist. Required classes/selectors are checked at runtime;
  there is no silent fallback to high-level tap/drag/typeText on unsupported runtimes.

The SDK serializes gestures and holds one native callback at a time. A direct
submission while that callback is pending fails with `INPUT_BUSY`. XCTest
receives complete event records, including all moves or keystrokes. Native calls are scheduled on the main queue without blocking it to await
completion. Owned event records, sender objects and callback blocks survive until
native completion. Each submitted event pins the Frida script until its callback
has returned and main-queue cleanup runs. A timeout cannot release that pin. If
XCTest never calls back, the host process must exit to reclaim the pending event.
The internal deadline starts before App main-queue target resolution
and covers time spent in the SDK gesture queue,
so an expired queued request cannot start a new gesture.

`SYNTHESIS_UNCERTAIN` means a submitted event has unknown completion, not that it was
cancelled. The backend retains in-flight objects and refuses further input, including
after a late callback, until the SDK script is reloaded by reconnecting. Inspect the App before deciding
on a new action. Never automatically replay an uncertain tap or text input.

The callback lifetime tests live in
`test/integration/ios-input-events.test.js`. Run the ApiDemo drive suites on a
device to verify keyboard behavior and the timeout and background lifecycles.
