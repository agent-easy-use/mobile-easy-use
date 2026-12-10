# 构建与调用

在应用项目中让 Agent 使用 `to-android-presets` 或 `to-ios-presets` 构建对应平台的 `presets.dist.js`。修改源码后重新构建。连接 ApiDemo、打开输入页，然后从应用项目根目录执行：

```sh
meu exec .meu/presets/android/presets.dist.js --method isInputPageVisible
```

页面可见时，返回 JSON 中的 `result` 为 `true`。项目函数提供观察值，是否符合预期由调用方或[测试](../test/)判断。
