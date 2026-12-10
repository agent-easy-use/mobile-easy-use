# 运行与重试

先按 [CLI 指南](../cli/session/connect.md) 建立会话，确认应用停在首页，然后运行：

```sh
meu exec ./input-page.test.js --method run
```

查看 `result` 中的测试报告，确认用例和断言是否通过。外层 `ok` 表示脚本调用成功，用例结果以报告为准。重新执行前先把应用退回首页，使点击步骤有相同的起点。

iOS 用例使用相同的测试结构，将页面目标换成应用的 accessibility identifier。多个用例需要同一段业务逻辑时，可将其提取为 [preset](../presets/)。
