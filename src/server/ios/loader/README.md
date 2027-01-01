# iOS App runtime loader

loader 在 `meu session connect` 建立 Frida 连接之前，将 App 包内的 MEU 原生库加载到 App 进程。它临时使用 LLDB 完成加载，然后 detach；后续 SDK 执行由 Frida 接管。

## 调用链与目录职责

```text
Session.open()
  → 启动 App 内的 XCTest，获取 PID
  → loadIOSRuntime({ deviceId, appId, simulator }, hostPid)
    → verifyHostProcess() 核对目标 App 与 XCTest 宿主 PID
    → runLLDB() 通过 xcrun python3 执行 run_lldb.py
      → LLDB attach，检查并加载原生库，然后 detach
    → validateLoadResult() 校验 PID、加载和分离结果
  → 连接 App 的 Frida Gadget
  → 加载 SDK，校验 runtime 平台与 App 身份
```

XCTest、loader 和 Frida 返回的 PID 必须一致。

| 文件 | 职责 |
| --- | --- |
| [index.js](./index.js) | 核验 XCTest 宿主进程，配置并执行 LLDB，检查加载结果和 PID |
| [run_lldb.py](./run_lldb.py) | 创建临时 LLDB 实例，在单一命令线程中执行加载命令，返回退出状态并销毁实例 |
| [load_mobile_easy_use.py](./load_mobile_easy_use.py) | 在 LLDB 中解析目标进程、调用 dlopen、处理初始化期间的调试协议、detach |
| [darwin_loader_protocol.py](./darwin_loader_protocol.py) | 解析 Mach-O 导出表及 Frida PAGE_PLAN 数据 |

## 为什么需要 LLDB

App 包中包含动态库，不代表这些库已加载到进程。当前 iOS 集成通过 LLDB 在目标进程内调用 `dlopen`，加载：

```text
App.app/Frameworks/MobileEasyUse.dylib
App.app/Frameworks/MobileEasyUseRuntime.dylib
```

前者是 MEU Bridge，后者提供运行时及 Frida Gadget 能力。加载并初始化后，Server 才能连接 Gadget。这里不安装 App、不复制动态库；设备需已启动，App 需已安装并具备调试及原生库加载条件。

## 模拟器与真机的加载过程

XCTest 启动目标 App 后，`startHost()` 将就绪日志中的 PID 传给 Loader。进程退出或身份不匹配时直接报错，避免附加到其他进程。

**模拟器** 通过 simctl 获取 App 路径，检查两个库和宿主可执行文件路径。通过 ps 核对进程的完整路径。

**真机** 通过 devicectl 并行查询 Bundle ID 对应的安装路径和 PID 对应的进程信息，直接读取标准输出中的 JSON。仅当可执行文件位于目标 App 根目录时才附加 LLDB，排除扩展进程。

真机 attach 前，临时 LLDB 进程通过 `target.parallel-module-load false` 串行加载模块，规避 [LLVM #234132](https://github.com/llvm/llvm-project/pull/234132) 描述的 DeviceSupport 路径缓存并发问题。模拟器沿用默认加载方式。

**共用的 LLDB 配置：**模拟器和真机均在 attach 前关闭 `symbol-file.dwarf-debugmap`，在 `wait_for_process` 确认进程停止后关闭 `symbol-file.symtab`。attach 阶段保留 symtab，以建立 dyld 模块跟踪；不能将两个插件都提前关闭，也不能仅以真机 attach 命令返回作为关闭时机。配置只影响本次临时 LLDB 进程，不修改全局设置。

Node.js 通过 `xcrun lldb -P` 获取当前 Xcode 的 Python 绑定路径，再用 `xcrun python3` 执行 `run_lldb.py`，不硬编码 Xcode 安装位置。命令解释器不启动后台事件处理线程：attach 期间由 `wait_for_process` 消费事件，后续由同步 `Continue()` 处理停止事件。命令失败返回非零退出码，LLDB 实例在 `finally` 中销毁。

XCTest 就绪时 App 已通过主入口。加载期间允许其他 App 线程运行，以完成 Runtime 初始化。

## 加载与重复调用

Python 首先检查进程中两个库的加载状态：

- 两个库均已加载：返回 `already-loaded`，不再调用 dlopen。
- 尚未加载：先加载 Bridge，再显式加载 Runtime。
- 只有 Bridge 已加载：继续加载 Runtime。
- 库数量或组合不符合预期：报错，不将异常状态当作成功。

显式调用 Runtime 的 dlopen，也用于等待其初始化完成，即使 Bridge 已通过依赖关系带入 Runtime。loader 要求 dlopen 成功返回非零句柄，再检查最终映像状态；仅看到库出现在内存中不足以证明初始化成功。

dlopen 地址统一从目标进程内存解析：先通过 debugserver 的 `jGetLoadedDynamicLibrariesInfos` 查询模块路径和加载地址，使用 `report_load_commands: false` 避免传输完整模块元数据；再读取 `libdyld.dylib` 的 arm64 Mach-O 导出表，定位 `_dlopen` 并校验地址位于可执行段。同一次加载只解析一次，Bridge 和 Runtime 共用该地址。不查询 LLDB 符号表，不依赖本地 dyld 副本，也不使用固定的系统版本偏移。若进程尚未报告 libdyld 或模块匹配不唯一，明确报错。

部分 arm64 Runtime 在初始化期间会触发 `brk #1337` PAGE_PLAN 请求。loader 校验请求并通过调试器写入计划要求的边界字节、确认请求，然后继续同一次 dlopen。它不会重新执行一个结果不明确的 dlopen，也不会在加载完成后保留常驻调试服务。

当前 loader 只处理 Runtime 提交的页面范围，不扫描匿名可执行页或在异常后猜测并补写页面。Runtime 保持 Frida 官方版本，不维护源码补丁。

## 成功、失败与资源释放

Node 入口要求结果包含 `ok: true`、`loadState: loaded/already-loaded` 和 `detachState: detached`。加载失败会使 connect 失败，不继续创建 App 的 Frida 连接。

Python 正常路径显式 detach；异常路径通过 `finally` 尝试 detach。Node.js 等待 LLDB 结束并检查返回的 PID 是否与 XCTest 一致。日志会记录加载状态、App PID 和 LLDB detach，便于确认加载任务已经结束。

这些是正常退出和可捕获异常的清理路径，不保证 SIGKILL 等强制终止时仍能执行。各加载阶段有自己的等待上限，CLI 的 connect 等待超时则是另一层机制：CLI 超时不会取消后台加载。

加载结束后，LLDB 不归 Session 长期持有。App 内的原生库保留到 App 进程退出；`Session.close()` 卸载 SDK 脚本，分离 Frida，保留 XCTest，不调用 dlclose。因而关闭后重新 connect 可以复用已加载的 runtime；App 重启后则需要重新加载。

Loader 完成时，Gadget 可能仍在异步启动。Loader 不轮询 8484 端口。Session 在激活 App 后连接 Frida，校验 Runtime 和 App 身份。Android 和 iOS 共用 5 秒的 attach 取消计时器，连接失败时直接报错。每次提交输入事件前，SDK 再检查 XCTest 能力和前台状态。
