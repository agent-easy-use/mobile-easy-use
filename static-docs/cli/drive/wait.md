# meu drive wait

等待单个控件出现、可见或达到其他预设状态时，使用 `meu drive wait`。如果要组合多个检查或等待业务状态，在脚本中调用 [drive.waitUntil](../../sdk/drive/wait.md#waitUntil)，再用 [meu exec](../exec.md) 执行脚本。

## 示例

```sh
meu drive wait --target R.id.api_input_root --state visible
```

## 参数

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `--target` | 必填 | 控件标识或路径，供 SDK 在每次检查时重新定位。参见[元素定位](../../intro/element.md)。 |
| `--state` | 必填 | 等待条件：exists、visible、hidden、focused 或 enabled。 |
| `--timeout-ms` | 可选 | CLI 等待响应和设备等待控件状态都使用此时长，单位为毫秒，正整数，默认 5000。 |
| `--interval-ms` | 可选 | 检查间隔，正整数毫秒，默认 100。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

## 返回值

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result.ok` | boolean | 操作成功时为 true。 |

如果 CLI 先报告请求超时，设备上的等待可能仍在进行。
