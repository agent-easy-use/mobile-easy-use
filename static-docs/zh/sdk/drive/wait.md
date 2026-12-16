# drive · 等待条件

等待页面就绪时，`wait` 适合单个控件，`waitUntil` 适合组合多个检查或读取业务状态。两者都会先立即检查一次。

## drive.wait {#wait}

轮询一个控件的指定状态。标识和路径会在每次检查时重新定位。

### 示例

```js
const ready = await drive.wait('R.id.api_input_root', 'visible', { timeoutMs: 3000 })
if (!ready.ok) throw new Error(ready.error.message)
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `target` | 必填。控件标识、路径或原生 View / UIView，见[元素定位](../../intro/element.md)。 |
| `state` | 必填：exists、visible、hidden、focused 或 enabled。hidden 要求目标存在且不可见。 |
| `options.timeoutMs` | 可选正有限数，默认 5000 毫秒。 |
| `options.intervalMs` | 可选正有限数，默认 100 毫秒。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `ok` | boolean | 满足条件时返回 {ok: true}。 |
| `error.code`、`error.message` | string | 失败时返回错误码和说明，例如 TIMEOUT 或 INVALID_ARGUMENT。 |
| `error.lastCheckError` | string，可选 | 超时之前检查曾抛错时，可包含最近的错误。 |

## drive.waitUntil {#waitUntil}

逐次执行自定义谓词，直到返回 true。例如等待加载指示器从层级中移除。

### 示例

```js
const gone = await drive.waitUntil(async () =>
  !(await inspect.ui.isExisting('R.id.loading_indicator'))
)
if (!gone.ok) throw new Error(gone.error.message)
```

### 参数

| 参数 | 说明 |
| --- | --- |
| `predicate` | 必填函数，返回 boolean 或 `Promise<boolean>`。每次等待上一次检查结束再继续。 |
| `options.timeoutMs` | 可选正有限数，默认 5000 毫秒。 |
| `options.intervalMs` | 可选正有限数，默认 100 毫秒。 |

### 返回值

| 值或字段 | 类型 | 说明 |
| --- | --- | --- |
| `ok` | boolean | 满足条件时返回 {ok: true}。 |
| `error.code`、`error.message` | string | 失败时返回错误码和说明，例如 TIMEOUT 或 INVALID_ARGUMENT。 |
| `error.lastCheckError` | string，可选 | 超时之前检查曾抛错时，可包含最近的错误。 |

超时期限不能中断一次仍在进行的检查。

输入手势由 SDK 调度到所需线程。`waitUntil` 在每次轮询时调用你的谓词；如果谓词直接读取原生 UI 属性，用 `common.runOnMainThread` 包住这次读取。
