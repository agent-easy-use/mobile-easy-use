# meu exec

在应用会话中执行一个 ES 模块，并取回指定导出函数的结果。编写脚本时，运行 `meu help js`，可查看运行环境、SDK 用法和类型声明的位置。

## 常见调用

将数字 41 作为参数传给脚本，读取计算结果：

```sh
meu exec 'export default function(args) { return args.value + 1 }' --args '{"value":41}'
```

## 二级子命令

`exec` 没有二级子命令。选择[内联源码](#内联源码)或[脚本文件](#脚本文件)，每次只提供一种来源。

## 内联源码

内联模块用 `export default` 导出函数。入口可以是异步函数，`exec` 等待它完成后返回结果。

```sh
meu exec 'export default function(args) { return args.value + 1 }' --args '{"value":41}'
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `<script>` | 必填 | 内联 ES 模块源码，与脚本文件二选一。 |
| `--args` | 可选 | 一个 JSON 值，整个值作为一个实参传给导出函数。 在 shell 中按 JSON 文本传入。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result` | JSON | 导出函数完成后的返回值。示例为数字 42。 |

## 脚本文件

文件路径使用绝对路径或以 `./`、`../` 开头。默认调用默认导出，在路径后加 `#函数名` 可选择具名导出。

```sh
meu exec ./input-page.test.js#run
```

**参数**

| 参数 | 要求 | 说明 |
| --- | --- | --- |
| `<file>`（位置参数） | 必填 | ES 模块文件路径；相对路径基于 CLI 当前工作目录。 |
| `--args` | 可选 | 一个 JSON 值，整个值作为一个实参传给导出函数。 在 shell 中按 JSON 文本传入。 |
| `--session` | 可选 | 目标会话 ID；只有一个就绪会话时可省略。 |
| `--port` | 可选 | 整数，选择本机后台；默认使用客户端配置的端口，通常为 48484。 |

**返回**

| 返回字段 | 类型 | 说明 |
| --- | --- | --- |
| `result` | JSON | 导出函数完成后的返回值。示例为 run 导出的测试报告。 |

每次执行都会重新读取入口文件。模块可用 `./` 或 `../` 静态导入带 `.js` 或 `.mjs` 扩展名的文件。文件中的导入相对于所在文件解析，内联源码中的导入相对于调用端工作目录解析。依赖在同一会话内复用，更新依赖后可重新连接并创建新会话以加载新版。动态 `import()`、裸包名和 Node 内置模块会报错。

## 回调模块

CLI 的 `--xxx-js` 参数和 MCP 对应的 `xxx-js` 字段接受两种字符串：完整的 ES 模块源码，或模块文件路径。内联源码用 `export default` 导出同步函数。文件可以用默认导出，也可以用 `#名称` 选择具名导出。Android 的源码行 `condition` 也采用这个约定。

例如，把下面的函数保存到当前目录的 `hooks.js`：

```js
export function captureCount() {
  return { quantity: 'count' }
}
```

以下两种写法都会在 Android 源码行命中时记录局部变量 `count`：

```sh
meu inspect source --file ./Cart.java --line 42 --capture-js './hooks.js#captureCount'
meu inspect source --file ./Cart.java --line 42 --capture-js 'export default () => ({ quantity: "count" })'
```

CLI 相对路径以调用命令的目录为准，MCP 以服务启动目录为准。入口模块可以用相对路径静态导入其他 `.js` 或 `.mjs` 文件。每个回调参数单独加载入口，即使两个参数引用同一个文件，各自的入口变量也独立。已安装的回调在后续命中时保留入口状态，通过 `import` 加载的依赖在同一会话内共享。
