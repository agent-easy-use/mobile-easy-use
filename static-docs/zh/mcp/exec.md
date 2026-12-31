# exec

在应用会话中执行一个 ES 模块，并取回指定导出函数的结果。编写脚本时，在终端运行 `meu help js`，可查看运行环境、SDK 用法和类型声明的位置。

## 常见调用

检查购物车是否可见。将 `R.id.cart` 换成自己的控件标识。

```json
{"script":"export default () => inspect.ui.isVisible(\"R.id.cart\")"}
```

购物车可见时返回的 `structuredContent` 示例

```json
{"result":true}
```

## 内联源码

用 `export default` 导出函数。要复用同一段脚本，可通过 `args` 传入不同的控件标识。MEU 会等待异步调用完成。

```json
{"script":"export default ({ target }) => inspect.ui.isVisible(target)","args":{"target":"R.id.cart"}}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `script` | 必填 | 内联 ES 模块源码，与脚本文件二选一。 |
| `args` | 可选 | 一个 JSON 值，整个值作为一个实参传给导出函数。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result` | JSON | 导出函数完成后的返回值。此处为表示控件是否可见的布尔值。 |

## 脚本文件

文件路径使用绝对路径或以 `./`、`../` 开头。默认调用默认导出，在路径后加 `#函数名` 可选择具名导出。

将[测试脚本](../test/write.md)放在 MCP 服务的工作目录下。

```json
{"script":"./input-page.test.js#run"}
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `script` | 必填 | ES 模块文件路径；相对路径基于 MCP 启动目录。 |
| `args` | 可选 | 一个 JSON 值，整个值作为一个实参传给导出函数。 |
| `session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `structuredContent.result` | JSON | 导出函数完成后的返回值。示例为 run 导出的测试报告。 |

每次执行都会重新读取入口文件。模块可用 `./` 或 `../` 静态导入带 `.js` 或 `.mjs` 扩展名的文件。文件中的导入相对于所在文件解析，内联源码中的导入相对于调用端工作目录解析。依赖在同一会话内复用，更新依赖后可重新连接并创建新会话以加载新版。动态 `import()`、裸包名和 Node 内置模块会报错。
