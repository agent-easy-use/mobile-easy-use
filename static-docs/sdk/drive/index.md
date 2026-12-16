# drive · Interact with the app

## Why use drive?

To test a cart refresh, tap Refresh and let the app handle the touch, request data, and update the screen. Repeat these interactions in scripts with taps, long presses, text input, and scrolling.

The list may still be loading when the tap finishes. Separate the tap and the wait for an empty state to distinguish input failures from a screen that never becomes ready.

## Supported APIs

| API | Purpose |
| --- | --- |
| [drive.click](./input.md#click) | Tap a control or position to open the cart, for example. |
| [drive.longPress](./input.md#longPress) | Press and hold to open an item menu. |
| [drive.input](./input.md#input) | Find a field and enter text. |
| [drive.scroll](./input.md#scroll) | Swipe in a given direction within an area. |
| [drive.wait](./wait.md#wait) | Wait for existence, visibility, hidden state, focus, or availability. |
| [drive.waitUntil](./wait.md#waitUntil) | Poll a custom condition, such as loading finished and checkout enabled. |
