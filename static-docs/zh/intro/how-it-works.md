# MEU 的工作原理

MEU 通过 **Frida** 在应用内执行 SDK，读取原生控件、观察或替换方法调用。模拟用户输入时，Android 使用 **InputManager**，iOS 使用 **XCTest**。

![MEU 架构图：CLI 和 MCP 共享后台与 Frida 会话，下方按 Android、iOS 对照原生对象访问、输入执行和源码行调试的实现。](./images/meu-architecture.svg)

## Frida：把命令送到应用里

以 `inspect ui visible` 为例。CLI 将目标标识交给本机 MEU 后台，后台找到对应的应用会话，通过 Frida RPC 调用已加载的 SDK。SDK 在应用中找到 Android View 或 iOS UIView，读取它此刻的可见状态，再把结果沿原路返回。MCP 复用同一个后台和会话，也能检查刚才那个页面。[元素定位](./element.md)

方法级的 `inspect` 和 `override` 也走这条路径。假设购物车页面调用 `getCount()` 获取商品数量：观察这个方法时，SDK 让原方法继续执行，并记录调用及其返回值；为它设置固定返回值时，匹配的调用会收到指定值。两端分别通过 Frida 的 Java 和 Objective-C 桥接访问对应的方法。[观察命令](../cli/inspect/method.md) · [覆盖命令](../cli/override/method.md)

## InputManager / XCTest：让输入经过平台事件系统

要验证购物车空状态，可以先让 `getCount()` 临时返回 0，再点击「刷新」。两端都由 MEU SDK 在 App 内[定位按钮](./element.md)。

- **Android** 上，SDK 通过 InputManager 发送触摸事件，由系统分发给目标控件。
- **iOS** 上，SDK 在 App 内直接调用 XCTest 执行手势和文本输入。

点击成功说明输入动作完成。刷新可能仍在进行，所以测试通常再用 `drive wait` 反复检查空状态提示是否可见，随后读取页面结果。[drive 命令参考](../cli/drive/)

## 在指定源码行读取和修改局部变量

如果要回答「刷新函数执行到这一行时，局部变量 `count` 是多少」，只看方法返回值就缺少了中间状态。`inspect source` 按源码文件和行号建立观察点；执行命中后，再从当时的栈帧采集变量。`override source` 则可以在命中时改写局部值。Android 还支持提前返回。

| 平台 | 源码行请求如何执行 |
| --- | --- |
| Android | SDK 调用应用内的原生调试组件，通过 ART 提供的 JVMTI 接口将源码行映射到执行位置，在断点命中时访问 Java 栈帧。 |
| iOS | MEU 用 Xcode 工具从本地构建产物或匹配的 dSYM 中查找指令地址和变量位置，执行到该指令时由 Frida 读取或修改局部变量。 |

建立 iOS 会话时，MEU 通过 LLDB 加载运行时，加载完成后即分离。详见[源码行观察](../cli/inspect/source.md)和[源码行覆盖](../cli/override/source.md)。

观察任务和临时覆盖属于创建它们的会话。验证完成后，用 `watchId` 停止观察，用 `overrideId` 移除覆盖；已经渲染出来的页面按应用自己的刷新流程更新。
