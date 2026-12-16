# 调用项目函数

连接 Android ApiDemo 并打开输入页，在应用项目根目录执行：

```sh
meu exec ./.meu/presets/android/input-page/index.js#isInputPageVisible
```

页面可见时，返回 JSON 中的 `result` 为 `true`。项目函数提供观察值，是否符合预期由调用方或[测试](../test/)判断。
