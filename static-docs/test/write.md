# Write tests

Create `input-page.test.js`. Get registration and assertion functions from `Test.create()` and export `list` and `run` for the CLI.

```js
const { describe, test, expect, list, run } = Test.create()
export { list, run }

describe('ApiDemo input demo', () => {
  test('the input screen opens after tapping the menu item', async () => {
    await drive.click(R.id.api_menu_input)
    await drive.wait(R.id.api_input_root, 'visible')
    expect(await inspect.ui.isVisible(R.id.api_input_root)).toBe(true)
  })
})
```

## Setup and cleanup

To use hooks, add `beforeEach` and `afterEach` to the names you take from the same `Test.create()` call above.

Register tests and hooks in a synchronous `describe` callback. Put async setup in `beforeEach` and cleanup such as stopping watches or removing overrides in `afterEach`. Add this log check in the same file.

```js
describe('Input screen logs', () => {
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
  test('logs after a tap', async () => {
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

Run this group separately from the ApiDemo home screen. The runner tries each cleanup hook in declaration order after setup or test failure. Handle incomplete setup in cleanup code.

## Choose assertions

| What to verify | Syntax |
| --- | --- |
| A value or plain JSON structure | `expect(visible).toBe(true)` uses Object.is. `expect(items).toEqual([{ id: 1 }])` compares structure. |
| Numeric range | Use `toBeGreaterThan`, `toBeGreaterThanOrEqual`, `toBeLessThan`, or `toBeLessThanOrEqual` with numbers on both sides. |
| Text or collection | `expect(title).toMatch(/Cart/)` matches a regex. `expect(tags).toContain('cart')` checks membership. |
| Negation | `expect(items).not.toContain('deleted')`. Read and argument validation errors still propagate. |

### Compare screenshots

Place an approved PNG or JPEG baseline on the host. Relative paths resolve from the CLI working directory. Use element screenshots for single controls and window screenshots for full layouts.

```js
await expect(R.id.api_input_root).toMatchElementScreenshot('./baselines/input.png')
await expect().toMatchWindowScreenshot('./baselines/window.jpg', { maxDiffPixelRatio: 0.01 })
```

Use `await` for screenshot assertions. For equal dimensions, `maxDiffPixelRatio` allows a fraction of differing pixels from 0 to 1 (default 0). Different dimensions always fail. Provide the baseline in advance.
