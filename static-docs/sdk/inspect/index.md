# inspect · Observe a running app

## Why use inspect?

If the cart still shows the old count after a refresh, compare what the screen displays with what the app did. Did the refresh method run? What count did it return?

UI queries read control state, hierarchy, layout, style, or images **now**. Log, method, and source watches record events **over time**. Start a watch, tap Refresh, and compare the calls with the screen.

## Supported APIs

| Target | API | Questions |
| --- | --- | --- |
| Control state | [isExisting](./ui.md#isExisting)、[isVisible](./ui.md#isVisible)、[isHidden](./ui.md#isHidden) | Does the control exist? Is it visible or hidden? |
| Control state | [isFocused](./ui.md#isFocused)、[isEnabled](./ui.md#isEnabled) | Is the field focused? Is the button enabled? |
| Hierarchy | [tree](./ui.md#tree) | Which controls are in this container and where are they relative to one another? |
| Layout | [layout](./ui.md#layout) | How big is the control? What are its insets? Which layout rules affect its size? |
| Style | [style](./ui.md#style) | Why is only part of the control visible? What text, font size and color does it use? |
| Screenshot | [screenshotWindow](./ui.md#screenshotWindow)、[screenshotElement](./ui.md#screenshotElement)、[screenshotElementInWindow](./ui.md#screenshotElementInWindow) | What does the window or control look like? Where is it in the window? |
| Logs | [inspect.log.watch](./log.md) | Which messages appeared for this tag during the action? |
| Method calls | [inspect.method.watch](./method.md) | When did it run, how long did it take, and what were the arguments and result? |
| Source location | [inspect.source.watch](./source.md) | Did execution reach the line? What were the local values? |

Call UI methods through `inspect.ui`, e.g. `inspect.ui.tree(target)`. All three `watch` methods return a watchId. Use `inspect.current(watchId)` for cumulative records or `inspect.stop(watchId)` for a final snapshot.
