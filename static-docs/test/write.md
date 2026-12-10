# 编写用例

新建 `input-page.test.js`。用 `Test.create()` 获取用例注册函数和断言，导出 `run` 供 CLI 调用。

```js
const { describe, test, expect, run } = Test.create()
export { run }

describe('ApiDemo 输入示例', () => {
  test('点击入口后显示输入页', async () => {
    const clicked = await drive.click(R.id.api_menu_input)
    expect(clicked.ok, '点击输入示例入口').toBe(true)

    const visible = await drive.waitUntil(() =>
      inspect.ui.isVisible(R.id.api_input_root)
    )
    expect(visible.ok, '输入页在等待时间内出现').toBe(true)
  })
})
```
