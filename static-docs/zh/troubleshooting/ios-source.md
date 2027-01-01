# iOS 源码调试排障

MEU 会自动查找与 arm64 真机或模拟器上运行的 App 匹配的构建产物。源码调试失败时，按报错选择下方对应的处理方式，修改后重新执行命令即可。

配置文件位于运行 MEU 的目录下，路径为 `.meu/config.json`。使用 MCP 时，以 MCP 服务的工作目录为准。

## 找不到匹配的 Xcode 构建产物 {#build}

先确认本地构建产物与设备上安装的 App 来自同一次构建。必要时重新构建、安装并连接 App。

MEU 默认搜索 `~/Library/Developer/Xcode/DerivedData/` 和 `<projectRootPath>/DerivedData/`。如果使用自定义构建目录，将 `derivedDataPath` 设为包含 `Build/Products` 的目录。设置后只搜索该目录。

```json
{ "ios": { "debugger": { "derivedDataPath": "ios/DerivedData" } } }
```

## 调试符号缺失或不匹配 {#symbols}

如果原始构建文件不完整，可以重新构建并安装 App。如果已有匹配的 dSYM，也可以直接指定。源码属于某个 Framework 时，请使用同一次构建中该 Framework 的 dSYM。

```json
{ "ios": { "debugger": { "dsymPaths": ["./symbols/Cart.framework.dSYM"] } } }
```

当 `dsymPaths` 非空时，MEU 只使用列出的文件。相对路径以配置文件所在目录为基准，上例指向 `.meu/symbols/Cart.framework.dSYM`。如果读取或匹配失败，请检查路径和构建版本。删除该配置即可恢复自动查找。

## 在构建产物中找不到源码文件 {#paths}

先确认源码与运行中的版本一致，并且 App 已加载对应模块。如果编译时的源码目录与本机不同，可将编译路径映射到本地项目。

```json
{
  "ios": {
    "debugger": {
      "projectRootPath": "..",
      "sourceMap": { "/build/workspace": "." }
    }
  }
}
```

上例将项目根目录设为工作目录的上一级。MEU 会把 `/build/workspace/src/Cart.swift` 映射到项目根目录下的 `src/Cart.swift`。多个前缀匹配时，使用第一个。

`projectRootPath` 默认为工作目录。构建记录中的相对源码路径、相对的 `derivedDataPath` 和 `sourceMap` 目标路径均以项目根目录为基准。命令中的 `--file` 始终相对于工作目录解析。

## 同一个源码文件匹配多次 {#ambiguous}

如果多个模块都包含该文件，请[只指定目标模块的 dSYM](#symbols)。如果同一份 dSYM 中仍有多个匹配项，请改选能唯一定位目标代码的源码文件。

## 已有 watchId，却没有记录 {#empty}

`watchId` 表示观察已注册。先在 App 中触发目标操作，再用 `meu inspect current <watchId>` 查看记录。如果 `data` 仍为空，先用 `meu inspect stop <watchId>` 停止观察，再去掉 `--condition-js` 重新观察，并确认当前版本确实会执行这一行。若记录中只有变量缺失，检查快照里的 `error`。

## 能读取变量，却不能修改 {#read-only}

iOS 的方法和函数参数只读。请检查[支持的变量类型](../cli/override/source.md)，选择变量初始化之后、使用之前的可执行行。如果仍不可写，尝试关闭编译优化后重新构建并安装 App。

## 已有 overrideId，但效果没有变化 {#no-effect}

`overrideId` 表示覆盖已注册。触发目标操作后，检查条件是否成立，以及程序是否在更早的位置就使用了原值。先用 `meu override remove <overrideId>` 移除覆盖，再通过 [inspect source](../cli/inspect/source.md) 单独确认这一行能否命中、变量值是否符合预期。
