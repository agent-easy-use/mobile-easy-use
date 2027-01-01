# 编写用例

新建 `input-page.test.js`。用 `Test.create()` 获取用例注册函数和断言，导出 `list` 和 `run` 供 CLI 查看或运行用例。

```js
const { describe, test, expect, list, run } = Test.create()
export { list, run }

describe('ApiDemo 输入示例', () => {
  test('点击入口后显示输入页', async () => {
    await drive.click(R.id.api_menu_input)
    await drive.wait(R.id.api_input_root, 'visible')
    expect(await inspect.ui.isVisible(R.id.api_input_root)).toBe(true)
  })
})
```

## 准备与清理

使用钩子时，在上面同一次 `Test.create()` 的解构列表中加入 `beforeEach` 和 `afterEach`。

在 `describe` 的同步回调里注册用例和钩子。把异步准备工作放进 `beforeEach`，把释放观察、移除覆盖等清理工作放进 `afterEach`。例如，在同一个测试文件中添加一组日志检查：

```js
describe('输入页日志', () => {
  let watchId
  beforeEach(async () => {
    watchId = await inspect.log.watch(['MEU.ApiDemo'])
  })
  afterEach(async () => {
    if (watchId) {
      const snapshot = await inspect.stop(watchId)
      watchId = undefined
      expect(snapshot.error).toBe(undefined)
    }
  })
  test('点击后记录日志', async () => {
    await drive.click(R.id.api_menu_input)
    await drive.waitUntil(async () => {
      const snapshot = await inspect.current(watchId)
      return snapshot.data.length > 0 || snapshot.error !== undefined
    })
    const snapshot = await inspect.current(watchId)
    expect(snapshot.error).toBe(undefined)
    expect(snapshot.data.length).toBeGreaterThan(0)
  })
})
```

此例需要从 ApiDemo 首页运行，可按组单独选择。准备或用例失败后，运行器仍按声明顺序尝试每个清理钩子，因此清理代码要能处理只完成了一部分的准备工作。

## 选择断言

| 需要验证的内容 | 写法 |
| --- | --- |
| 一个值或普通 JSON 结构 | `expect(visible).toBe(true)` 用 Object.is 比较，`expect(items).toEqual([{ id: 1 }])` 比较结构。 |
| 数值范围 | 使用 `toBeGreaterThan`、`toBeGreaterThanOrEqual`、`toBeLessThan` 或 `toBeLessThanOrEqual`，两边都传数值。 |
| 文本或集合 | `expect(title).toMatch(/购物车/)` 匹配正则，`expect(tags).toContain('cart')` 检查成员。 |
| 反向条件 | `expect(items).not.toContain('deleted')`。读取数据或参数校验失败时，错误仍会传播。 |

### 比对截图

把已经确认的 PNG 或 JPEG 基准图放在主机上。相对路径从运行 CLI 的工作目录解析。元素截图适合检查单个控件，窗口截图适合检查整页布局。

```js
await expect(R.id.api_input_root).toMatchElementScreenshot('./baselines/input.png')
await expect().toMatchWindowScreenshot('./baselines/window.jpg', { maxDiffPixelRatio: 0.01 })
```

截图断言需要 `await`。两张图尺寸相同时，`maxDiffPixelRatio` 指定允许的差异像素比例，范围为 0 到 1，默认 0。尺寸不同会判定为不匹配。基准文件需要预先提供。
