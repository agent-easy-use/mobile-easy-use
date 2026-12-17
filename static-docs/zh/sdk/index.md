# SDK：在应用中编写脚本

## 使用场景

需要从同一个应用会话中点击按钮、检查页面并返回业务结果时，可以把这些步骤写进一个 ES 模块。通过 [CLI exec](../cli/exec.md) 或 [MCP exec](../mcp/exec.md) 执行。

## 示例

在 Android ApiDemo 首页，将以下内容保存为 `open-input.js`，运行 `meu exec ./open-input.js`。

```js
export default async function() {
  await drive.click('R.id.api_menu_input')
  await drive.wait('R.id.api_input_root', 'visible')
  return true
}
```

## 参数

| 入口 | 输入 |
| --- | --- |
| [drive](./drive/) | 控件与手势参数，或要等待的条件 |
| [inspect](./inspect/) | UI 目标，或标签、方法、源码位置 |
| [override](./override/) | 方法、字段或源码位置及替换值 |

## 返回值

| 入口 | 返回值 |
| --- | --- |
| [drive](./drive/) | 成功时无返回值，失败时抛出异常。 |
| [inspect](./inspect/) | UI 查询直接返回值；watch 返回会话内的 watchId。 |
| [override](./override/) | 返回 overrideId，通过 override.remove(overrideId) 移除。 |

## 迁移已有脚本

- **操作和等待**。直接 `await drive.click(target)` 或 `await drive.wait(target, 'visible')`。删除对返回值的 `ok` 检查。需要恢复时，用 `try…catch` 读取异常的 `code` 和 `message`。
- **观察记录**。`inspect.current(id)` 和 `inspect.stop(id)` 返回对应的[日志](./inspect/log.md)、[方法](./inspect/method.md)或[源码](./inspect/source.md)快照。成功时只有 `data` 和可用的源码绑定状态。采集失败时会附带 `error`，已采集的记录仍可读取。每条记录都包含 `timestamp`、`threadId` 和 `threadName`。
- **截图**。默认返回文件路径和宽高。使用 `inspect.ui.screenshotWindow({ detailed: true })` 获取截图区域等额外信息。

这些变化适用于应用内 JavaScript，包括通过 `meu exec` 执行的脚本。CLI 和 MCP 的内置命令保留原有响应格式。

## 补充说明

API 名称采用 JavaScript 写法，例如 `drive.longPress`。原生对象留在应用内，watchId 和 overrideId 可以跨命令传递；返回给调用方的结果宜提取为布尔值、计数、字符串或普通对象。编写脚本时可在安装包中查阅对应平台的 `sdk/android/index.d.ts` 或 `sdk/ios/index.d.ts`，每个脚本使用其运行平台的声明。
