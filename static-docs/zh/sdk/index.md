# SDK：在应用中编写脚本

## 使用场景

需要从同一个应用会话中点击按钮、检查页面并返回业务结果时，可以把这些步骤写进一个 ES 模块。通过 [CLI exec](../cli/exec.md) 或 [MCP exec](../mcp/exec.md) 执行。

## 示例

在 Android ApiDemo 首页，将以下内容保存为 `open-input.js`，运行 `meu exec ./open-input.js`。

```js
export default async function() {
  const click = await drive.click('R.id.api_menu_input')
  if (!click.ok) return click
  return await drive.wait('R.id.api_input_root', 'visible')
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
| [drive](./drive/) | 动作结果，先检查 `ok`。 |
| [inspect](./inspect/) | UI 查询直接返回值；watch 返回会话内的 watchId。 |
| [override](./override/) | 返回 overrideId，通过 override.remove(overrideId) 移除。 |

## 补充说明

API 名称采用 JavaScript 写法，例如 `drive.longPress`。原生对象留在应用内，watchId 和 overrideId 可以跨命令传递；返回给调用方的结果宜提取为布尔值、计数、字符串或普通对象。编写脚本时可在安装包中查阅对应平台的 `sdk/android/index.d.ts` 或 `sdk/ios/index.d.ts`，每个脚本使用其运行平台的声明。
