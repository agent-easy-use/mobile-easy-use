# 运行与重试

从项目目录运行测试。

## 由 CLI 管理会话

`meu test` 自动连接一次，**测试结束时会关闭该会话，包括复用的已有会话**。将设备、应用和连接端点替换为实际值。

```sh
meu test --dir ./tests --platform android --device emulator-5554 --app com.example.shop --endpoint 127.0.0.1:8484
```

使用 `--file ./tests/cart.test.js` 可运行单个文件。目录模式按路径顺序递归执行 `*.test.js` 和 `*.test.mjs`。每个文件调用一次导出的 `run` 函数。

逐条进度和错误原因写入 stderr，stdout 最后输出一行汇总，例如 `3 passed, 0 failed`。用例、文件或清理失败时退出码非零。添加 `--no-progress` 可隐藏执行进度。

## 使用并保留已有会话

在[已连接的会话](../cli/session/connect.md)中，将应用置于用例要求的起始页面，然后运行：

```sh
meu exec ./input-page.test.js#run
```

查看 `result` 中的测试报告，确认用例和断言是否通过。外层 `ok` 表示脚本调用成功，用例结果以报告为准。每条用例都执行自己的准备和清理。准备失败时跳过该用例正文；所有清理钩子都会尝试，错误按阶段记入该用例的 `errors`。后续用例继续执行。重新执行前先把应用退回首页，使点击步骤有相同的起点。

iOS 用例使用相同的测试结构，将页面目标换成应用的 accessibility identifier。多个用例需要同一段业务逻辑时，可将其提取为 [preset](../presets/)。
