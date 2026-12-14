# inspect · 观察运行中的应用

## 为什么需要 inspect

点击「刷新」后，购物车仍然显示旧数量。要解释这个现象，需要把用户看到的结果与应用实际执行的过程联系起来：页面上的数量是多少？刷新方法有没有执行？方法返回时拿到的数量又是多少？

`inspect` 提供两种观察方式。UI 查询读取**此刻**的控件状态、层级、布局或画面。日志、方法和源码位置观察记录**一段时间内**发生的事件。调查刷新问题时，可以先开始观察，再点击刷新，最后把调用记录和页面结果对照起来。

## 已支持的 API

| 观察对象 | API | 可以回答的问题 |
| --- | --- | --- |
| 控件状态 | [isExisting](./ui.md#isExisting)、[isVisible](./ui.md#isVisible)、[isHidden](./ui.md#isHidden) | 控件是否存在？已找到的控件是否可见或隐藏？ |
| 控件状态 | [isFocused](./ui.md#isFocused)、[isEnabled](./ui.md#isEnabled) | 输入框是否获得焦点？按钮是否启用？ |
| 层级 | [tree](./ui.md#tree) | 指定容器里有哪些子控件？ |
| 布局 | [layout](./ui.md#layout)、[layoutInParent](./ui.md#layoutInParent)、[layoutInWindow](./ui.md#layoutInWindow)、[layoutInScreen](./ui.md#layoutInScreen) | 控件有多大？它在父视图、窗口或屏幕中位于哪里？ |
| 画面 | [screenshotWindow](./ui.md#screenshotWindow)、[screenshotElement](./ui.md#screenshotElement)、[screenshotElementInWindow](./ui.md#screenshotElementInWindow) | 整个窗口或单个控件长什么样？目标在窗口中的哪个位置？ |
| 日志 | [inspect.log.watch](./log.md) | 这次操作期间，指定标签输出了哪些消息？ |
| 方法调用 | [inspect.method.watch](./method.md) | 目标方法何时被调用、耗时多久、传入或返回了什么？ |
| 源码位置 | [inspect.source.watch](./source.md) | 是否记录到目标位置的命中？命中时局部变量是什么值？ |

表中的 UI 方法通过 `inspect.ui` 调用，例如 `inspect.ui.tree(target)`。三个 `watch` 方法返回 watchId，可调用 `inspect.current(watchId)` 读取累计记录，或用 `inspect.stop(watchId)` 结束观察并获取最终快照。
