# 运行与重试

从项目目录运行测试。

## 由 CLI 管理会话

`meu test` 自动连接一次，**只关闭本次新建的会话**。如果复用了已有会话，即使测试失败，该会话也会保留。将应用 ID 替换为实际值。指定平台有多台可用设备时，再添加 `--device` 指定设备。

```sh
meu test --dir ./tests --platform android --app com.example.shop
```

使用 `--file ./tests/cart.test.js` 可运行单个文件。目录模式按路径顺序递归执行 `*.test.js` 和 `*.test.mjs`。每个文件调用一次导出的 `run` 函数。

逐条进度和错误原因写入 stderr，stdout 最后输出一行汇总，例如 `3 passed, 0 failed`。用例、文件或清理失败时退出码非零。添加 `--no-progress` 可隐藏执行进度。

## 用 `meu exec` 获取详细报告

在[已连接的会话](../cli/session/connect.md)中，将应用置于用例要求的起始页面，然后运行：

```sh
meu exec ./input-page.test.js#run
```

查看 `result` 中的测试报告，确认用例和断言是否通过。退出码 0 表示脚本调用成功，用例结果以报告为准。每条用例都执行自己的准备和清理。准备失败时跳过该用例正文；所有清理钩子都会尝试，错误按阶段记入该用例的 `errors`。后续用例继续执行。重新执行前先把应用退回首页，使点击步骤有相同的起点。

iOS 用例使用相同的测试结构，将页面目标换成应用的 accessibility identifier。多个用例需要同一段业务逻辑时，可将其提取为 [preset](../presets/)。
