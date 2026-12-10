# Android / iOS SDK 声明审查

审查对象为提交 `855d67b` 的 [Android 声明](../../sdk/android/index.d.ts) 和 [iOS 声明](../../sdk/ios/index.d.ts)。读者假设是第一次用 `meu exec` 写 JS 的开发者或 Agent。以下覆盖公共入口、可调用成员、回调和结果对象。相同实现合并审查，平台差异在同一行标明。报告中的修改均为建议。

## 先修哪些

| 顺序 | 发现 | 使用者会遇到什么 | 建议 |
|---|---|---|---|
| 1 | Android 四个输入 API 各有四个重载，返回值与目标类型无关 | 已经合法的联合类型变量不能直接传给 `click`，TypeScript 报 TS2769；JS 支持同一调用 | 定义一个 `AndroidInputTarget = AndroidInspectUiTarget \| AndroidScreenLocation`，四个方法各留一个签名。保留各自动作的结果类型 |
| 2 | 双端 `waitUntil` 的 deadline 检查在 `await predicate()` 和成功判断之后 | 永不 settle 的 predicate 会一直挂起；超过时限才返回 true 的 predicate 仍可能成功。另外，CLI 的 exec 默认请求等待时间为 5 秒，示例里的 10 秒 SDK 等待可能先收到客户端 TIMEOUT | 声明明确“轮询等待预算”；分别说明设备等待和客户端等待。产品若要承诺硬超时，需要改实现并明确迟到结果的处理 |
| 3 | 双端截图 matcher 共用同一个宽泛的 `expect(actual?)` 返回类型 | `expect(42).toMatchWindowScreenshot(path)` 两端均可编译，运行时一定因传了 actual 而失败；空参数调用元素 matcher 同样会失败 | 给零参数和带 actual 的 expect 分别提供窗口/元素截图能力；保留现有通用 matcher 和 `.not` 的有效组合 |
| 4 | 双端 `override.code` 将两个动作参数均标为可选 | 单独传位置可以编译，两端安装时均抛出 `Provide overrides or earlyReturn` | 以重载表达“有变量映射”或“有 earlyReturn”；空映射仍用运行时校验，避免复杂类型 |
| 5 | `describe` 文档要求同步注册，`() => void` 允许传 async 回调；runner 直接调用且不等待 | 首次 await 后的用例注册已离开组；异步错误也可能脱离注册流程 | 优先补运行时保护和负例测试，再调整声明；单改 JSDoc 无法可靠阻止误用 |
| 6 | iOS 输入用 pt，树、布局、截图几何用 px，说明散落在多个类型上 | 把 layout 返回的屏幕中心直接传给 click，在高倍率屏幕上会点偏 | 在 `IOSScreenLocation` 和 `layoutInScreen` 互相引用。屏幕坐标从 px 转为 pt 要除以本次布局的 scale；元素自身的局部坐标还必须先换坐标系 |

**核验方法。** 运行仓库已有的 SDK 声明编译测试和 framework 测试，24 项通过。另用同一严格 TypeScript 检查器分别载入两端声明，验证以下反例。源码审查涵盖 JS、相关 Host 路径和原生 UI 查询；本次没有重新运行设备 E2E。涉及原生呈现和设备版本的结论应以对应设备用例复核。

| 额外类型探针 | Android | iOS | 实际使用契约 |
|---|---|---|---|
| ID/标识符与 UI path 的联合变量传给 click | 拒绝 | 接受 | 两端都按值分支识别两种目标 |
| `describe('g', async () => {})` | 接受 | 接受 | 注册是同步阶段 |
| `expect(42).toMatchWindowScreenshot('base.jpg')` | 接受 | 接受 | 窗口 matcher 要求 actual 为 undefined |
| `override.code({file:'foo', line:1})` | 接受 | 接受 | 两端先校验至少一种修改 |

证据见 [Android 输入入口](../../sdk/android/drive/index.js)、[iOS 输入入口](../../sdk/ios/drive/input/index.js)、[Android 轮询](../../sdk/android/drive/wait.js)、[iOS 轮询](../../sdk/ios/drive/wait.js)、[CLI 请求计时](../../src/client/request.js)、[测试注册](../../sdk/common/test/index.js) 和 [matcher 实现](../../sdk/common/test/expect.js)。

## 脚本入口与公共对象

| API | 准确性与使用者理解 | 精简或修改建议 |
|---|---|---|
| `main` / 具名导出（exec 约定） | SDK 已由会话加载。Android 文件头的 “Load the built android.js” 容易让脚本作者再加载一遍；iOS 文件头也从 Bootstrap 角度叙述 | 以一个可执行的 `export function main() { return runtimeStatus(); }` 开头。接着写明 `--args` 作为一个值传入、结果用普通数据、每次模块新建但会话共享 |
| 模块导入 | 两端文件头给出不支持导入的使用契约。server 的 `rejectImports` 目前是空函数，不能据此承诺遇到 import 就会提前报参数错 | 给作者的指令写成“提交自包含模块，提前打包依赖”。区分使用契约和运行时是否主动拒绝 |
| `runtimeStatus()` | 两端同步返回平台、available、可空 appId/releaseVersion。Android 的集成类缺失可抛出；iOS 版本符号缺失可返回 null。available 只检查对应语言桥 | 保留两端差异，删去调用者无需执行的加载步骤。示例应使用可空字段 |
| `Java` / `ObjC` | 由各端入口注入。Gum 的 ambient 声明同时包含 Java 和 ObjC，仅凭编辑器能补全不足以判断目标平台已提供哪个桥。iOS 的 README 还列了 Swift，而 SDK 入口显式安装的桥只有 ObjC | 文件开头列“本 SDK 安装的全局”，桥 API 链到当前依赖声明。另核实 Swift 的实际供应条件再修改 README，避免扩大 SDK 承诺 |
| `R.<type>.<name>`（Android） | Proxy 每次访问查当前 App 的资源，缺失返回 0；没有 Application 时抛错。传字符串 `'R.id.missing'` 走另一条解析路径，可能直接抛错 | 在 `R` 与 `findUiView` 之间加一条交叉说明。保留常用资源类型补全及索引签名；用 `R.id` 示例说明返回的是资源 ID |
| `element.findUiView` | 有效目标未命中返回 null，非法输入或桥故障可拒绝。Android 从焦点窗口查，path 允许同步 getter；iOS 从 key window 或可见窗口查，裸字符串表示 identifier。两端均逐级取首个匹配 | 各给一个“已知目标但当前未出现”的例子。Android 区分资源名不存在与存在但 View 未显示。iOS 说明 label 必须写成 path step |
| `common.runOnMainThread` | 两端只保证回调首个 await 之前在主线程；之后的 Promise 会被接纳。两端均在创建 Promise 前检查桥，iOS 声明漏写 ObjC 不可用时的同步 throw | 两端用同一句线程保证，补 iOS 的同步失败。写一个回调内同步读取并返回普通值的例子即可 |
| `common.currentThreadName` | 两端读当前调用线程，可返回 null，符合签名。线程名不唯一，也可能不存在 | 保留短签名；将 null 与未知线程关联，作为诊断信息使用 |
| `common.findClass`（iOS） | 先匹配精确类名并检查全部 selectors，再按模块后缀筛选；零个返回 null，多个抛歧义异常。selectors 元素声明为任意 string，但运行时要求方法符号前缀 | 和方法定义复用 `- ` / `+ ` 前缀类型；说明 selectors 是“类须同时实现的全部方法” |

实现依据：[Android 入口](../../sdk/android/index.js)、[iOS 入口](../../sdk/ios/index.js)、[exec](../../src/server/exec/index.js)、[资源](../../sdk/android/element/resources.js)、[Android 查询](../../sdk/android/element/query.js)、[iOS 原生查询](../../integration/ios/Sources/Internal/MEUUIQuery.m)、[iOS 类查找](../../sdk/ios/common/class.js)。

## drive

| API | 准确性与使用者理解 | 精简或修改建议 |
|---|---|---|
| `click` | Android 用 View 的位置和宽高取中心；iOS 对 UIView 检查可见区域与触点命中。两端成功都不足以证明业务回调或跳转已完成 | 用“完成后如何判断成功”的例子替换单独赋值给 result。Android 的目标检查不能推导无遮挡；iOS 强调传坐标与传 UIView 的命中保证不同 |
| `longPress` | 两端固定 600 ms；Android 成功对象同时有 pressDurationMs 和 durationMs，iOS 成功对象没有这些字段 | 当前保留已发布字段，注释说明 Android 两个时长字段的关系；签名只列 target，删重复目标重载 |
| `input` | 双端先点击再输入，都会保留原文本；Android 依赖键映射，iOS 点击完成不保证键盘焦点。textLength 按 JS 字符串长度，不能证明最终控件内容 | 把“失败时可能已经完成点击”放在方法上；保留两个平台的字符支持差异。验证文本应读取控件 |
| `scroll` | direction 是手指方向。Android 计算与显示边界相交的目标跨度的 60%；当前 “visible axis” 容易被理解成已检查祖先裁剪和遮挡。iOS 请求 300 pt，再按可用区域裁剪 | 明说距离会缩短。Android durationMillis 与同类返回的 durationMs 保持现状并标单位；iOS 解释 distance 是请求值，start/end 是实际计划端点 |
| `wait` | ID/path 每轮重新解析，原生对象检查同一实例。两端目标为 null 时包括 hidden 在内的所有状态均为 false；目标解析异常进入轮询重试，可能最终表现为 TIMEOUT | 写清“仍存在但隐藏”和“从层级消失”两个等待目标。后者用 `waitUntil` 判断存在性。未知 state 的立即失败与目标异常导致的超时分别说明 |
| `waitUntil` | 接受同步/异步布尔结果，按顺序轮询；非布尔结果立即返回 INVALID_ARGUMENT，异常会重试。超时错误可带 lastCheckError。一个晚到的 true 能成功 | 保留默认 5000/100 ms 各一次；注明单次 predicate 应有界。移动或修改 10 秒 CLI 使用示例，避免设备与宿主两层超时混淆 |

**失败契约。** Android 输入内部操作将异常转成 `ok:false`，但外层主线程调度在 Java 不可用时可先抛错；声明总述 “Failures resolve” 过宽。AndroidInputErrorCode 包含 FOCUSED_WINDOW_UNAVAILABLE，而当前错误映射没有产生该值的分支；先查兼容性，再决定标记保留值或删去。iOS 错误码采用开放字符串合理，可保留常见例子。两端优先教作者区分“拿到失败结果”“调用抛错”“CLI 超时、设备结果未知”。[Android 目标与错误映射](../../sdk/android/drive/input/utils.js) · [Android 滚动](../../sdk/android/drive/input/scroll.js) · [iOS 输入几何](../../sdk/ios/drive/input/input-geometry.js) · [iOS 调度](../../sdk/ios/drive/input/index.js)

## inspect.ui

| API | 准确性与使用者理解 | 精简或修改建议 |
|---|---|---|
| `isExisting` | 返回是否能解析到对象；直接传有效原生 View 时，即使已脱离窗口也可为 true | 把这个差异从 wait 注释同步到这里。合法查询未命中为 false，非法目标可能抛错 |
| `isVisible` | 双端都检查几何可见性、祖先状态与透明度，遮挡和业务可点击性另算 | 用“目标与可见区域有交集”替换 “Existing geometric visibility semantics”；与 click 的命中规则分开 |
| `isHidden` | 未命中时与 isVisible 同为 false，因此不能用来断言已移除 | 保留缺失语义，给一个三态表即可供 wait 和其余查询复用 |
| `isFocused` | Android 为 View.isFocused；iOS 为 isFirstResponder。两者均不足以证明软键盘可见 | 把两端具体判据写进各自注释 |
| `isEnabled` | Android 读对象自身 enabled；iOS 先检查自身 userInteractionEnabled，UIControl 还要 enabled。祖先和遮挡会另行影响实际交互 | 保留差异，在 iOS 注释中把两个条件写为“且” |
| `tree` | 深度 0 仅含根，默认 3、最大 64；每个节点含本地 bounds 和平台对象 target。iOS 需要窗口 scale。通过 exec 返回时，原生对象不能作为下一次调用的原生引用 | 保留原结构和深度限制；示例投影 className、bounds 等普通数据。无需为文档审查引入 locator |
| `layout` | 两端返回 px。Android 本地原点固定 (0,0)，iOS 使用 UIView.bounds，原点可能非零；iOS 还需要已挂载的窗口 | 写出 bounds 的参照物，分别保留 density/scale 的含义 |
| `layoutInParent` | bounds 属于父容器，targetBounds 是目标换算到父容器的轴对齐包围框；根节点没有可用父对象时可拒绝 | 用一句“两个矩形各是谁”替代抽象的 reference bounds |
| `layoutInWindow` | 返回窗口参照的两块矩形。Android 考虑 root 在窗口内的偏移；iOS 转到 owning window；两端需要窗口 | 说明不能把窗口内的 x/y 直接当作屏幕坐标 |
| `layoutInScreen` | 参照变为显示屏，targetBounds 是屏幕 px。布局描述原几何，不提供遮挡后的实际可点击区域 | iOS 加一句 `pt = px / scale`。若只需按元素点击，示例可直接传元素目标 |
| `screenshotWindow` | 捕获 App 窗口的层级绘制结果，Host 写文件，filePath 表示 Host 文件；设备系统全屏可能包含其他窗口 | 方法首句说明捕获范围和文件归属，其余共享字段放在 Screenshot 类型 |
| `screenshotElement` | 在所属窗口图像上裁剪，不画框；目标缺失、不可捕获或裁剪失败可拒绝 | 去掉 “existing ... implementation”，直接说明产物和失败条件；区分图片尺寸与 UI 元素原始尺寸 |
| `screenshotElementInWindow` | 输出是目标所属窗口；默认画框，false 保留窗口原图。三个连续 JSDoc 块可能让 IDE 只展示最后一块 | 合并为一个方法注释。区分 region（屏幕 px）、sourceBounds（窗口/root px）、highlight（图片 px）。清楚标出 false 时 highlight 为 null |

实现依据：[Android 状态](../../sdk/android/element/state.js)、[iOS 状态](../../sdk/ios/element/state.js)、[Android 布局](../../sdk/android/inspect/ui/layout.js)、[iOS 布局](../../sdk/ios/inspect/ui/layout.js)、[Android 截图](../../sdk/android/inspect/ui/screenshot.js)、[iOS 截图](../../sdk/ios/inspect/ui/screenshot.js)、[Host 文件与矩形](../../src/server/controller/annotate-screenshot.js)。

## 观察、结果与临时修改

| API | 准确性与使用者理解 | 精简或修改建议 |
|---|---|---|
| `inspect.log.watch` | tags 按精确值匹配，必须是非空数组，元素非空且不含 NUL。Android tag 对应平台日志；iOS tag 来自受支持的 NSLog 前缀。容量耗尽仍需 stop | 用 `readonly string[]` 接受调用者的只读列表，保留运行时校验。将容量和部分数据契约放在 watcher 文档同一处 |
| `inspect.method.watch` | Android 用 className、method 和可选参数类型选择方法；iOS 用带前缀的 selector。回调在被观察线程同步执行，返回记录保留原值，两端原生值表示不同 | 在该方法旁链接 enter、leave、filter 的输入输出。Android 的 threw 与 iOS 的异常边界应保留；示例记录普通值，避免让调用者误以为 stop 会管理其原生对象 |
| `inspect.code.watch` | Android 源路径相对于 Host，支持尚未绑定的位置；iOS 的位置类型还包括 address，condition/capture 是原生表达式字符串。iOS 此入口几乎没有方法文档 | 分别说明合法定义、返回 watcher 和采集失败时的数据。保持两端定义分开 |
| `AndroidCodeContext.get` | 只有当前命中回调执行期间可读，保存上下文后再次使用会抛错。返回值与被观察变量相关 | 给 get 单独补上有效期和返回值所有权说明；给 capture/condition 的参数命名，避免把上下文保存到异步任务 |
| `watcher.status` | registered/removed 描述注册资源。停止过程中或停止失败后，可能仍为 registered，同时 current 已经拒绝继续读取 | 避免把 registered 解释为“正在正常采集” |
| `watcher.current()` | 返回从启动起的累计快照；`ok:false` 可以附带部分 data。停止后 current 返回失败和空数据。方法记录里的嵌套原生值不保证深拷贝 | 展示一次读取时同时判断 ok 和 data。Android 源码 watcher 的 location 可缺省；显式说明 waiting 与零次命中并非同义 |
| `watcher.stop()` | 负责清理并返回最终快照。采集失败与移除失败都可能表现为 ok:false，能否重试清理看 status。方法观察不等待在途业务调用完成 | 在 watcher 类型给一个 try/finally 示例。说明最终记录仍可为 running，并避免遗失 stop 返回的错误 |
| `override.method` | 返回异步移除函数。Android 的 `any \| callback` 在 TypeScript 中退化为 any，无法提示回调参数；iOS 的 ABI 值与高层对象不同。平台冲突/移除顺序不同 | Android 分别描述常量与同步工厂，保留对动态桥值的兼容。iOS 保留同步要求和后装先移除说明。共用具名移除函数类型 |
| `override.field` | Android 通过 className/instance 二选一；iOS 接受实例的可写属性。两端都排除函数作为值。恢复使用安装时保存的值，期间业务写入可能被覆盖 | Android 保留互斥类型。iOS 将安装和恢复都需满足属性所在线程的示例放在同一代码块。避免以“幂等”暗示清理失败一定可重试 |
| `override.code` | 两端都需要至少一种修改；Android 同步回调的参数形状被 any 遮住；iOS 接受字符串表达式，Swift earlyReturn 的可靠性限制影响结果正确性 | 修正参数组合。分别为 Android 同步回调命名、为 iOS 保留原生表达式说明和既有可靠性限制。公开清理函数只承诺返回 Promise<void> |

实现依据：[Android 观察](../../sdk/android/inspect)、[iOS 观察](../../sdk/ios/inspect)、[Android 修改](../../sdk/android/override)、[iOS 修改](../../sdk/ios/override)。watcher、`get` 和移除函数都有会话内生命周期；将它们通过 exec 返回给 Host 无法得到可再次调用的函数。此规则在两个声明文件头各说明一次即可。

**移除函数的一处实现差异值得先确认。** iOS 的 `override.code` 在 `await stop()` 前就把 `removed` 置为 true。如果 Host 移除请求第一次失败，再调同一函数会直接 resolve，不能用这次成功判断资源已经释放。Android 的同名实现会在失败后清空正在移除的 Promise，允许重试。建议给 iOS 加一个“第一次清理失败、第二次调用”的故障测试，然后决定是否采用 Android 的成功后确认策略。这一项影响清理可靠性，仅增加说明不能解决问题。[iOS 封装](../../sdk/ios/override/code.js) · [底层清理](../../sdk/ios/common/debugger.js) · [Android 封装](../../sdk/android/override/code.js)

## Test 与断言

双端均调用同一套 [测试集合](../../sdk/common/test/index.js) 和 [matcher](../../sdk/common/test/expect.js)，图像判定由 [Host](../../src/server/controller/compare-screenshot.js) 完成。下表适用于两端。

| API | 准确性与使用者理解 | 精简或修改建议 |
|---|---|---|
| `Test.create()` | 每次创建独立的测试注册集合；同一 SDK 实例的运行互斥状态跨集合共享 | 给出一次解构、注册、导出 run 的小例子，避免每个 matcher 示例都再创建集合 |
| `describe` | 同步注册；组名唯一，不允许嵌套；同步抛错会丢弃本组。async 回调可通过类型检查，且回调返回的 Promise 被忽略 | 明示注册阶段必须同步。若改运行时，测试在第一次 await 后注册的用例不会静默丢失 |
| `test` | 只能在组内注册，同组名称唯一。callback 会被 await，返回 false 也算成功；抛错或断言失败才失败 | 保留“返回 false 不会失败”，比通用的“支持异步”更能防误用 |
| `beforeEach` | 按注册顺序运行；某个 setup 抛错时，本用例 body 和剩余 setup 被跳过 | 补一处失败路径，指向 afterEach 的部分初始化规则 |
| `afterEach` | 按注册顺序逐个尝试，前一个失败也继续；错误与 body/setup 错误并存 | 强调顺序和 `errors[]`，尤其是使用者以为清理会逆序执行时 |
| `list()` | 只返回注册名，保持注册顺序，适合在 run 前选择用例 | 现有签名可保留，无需增加状态字段 |
| `run(selection?)` | 空选择跑全部；选 test 需同时指定 describe。无匹配或重入会 reject；测试断言失败则 resolve 报告，余下为 notRun | 在示例中读取 `report.ok` 与各项 status。为“框架拒绝运行”和“运行完成有失败”各留一句 |
| `expect(actual?, message?)` | 创建断言集合。actual 的宽类型使非法 matcher 组合暴露给调用者；message 作为断言失败上下文 | 优先解决窗口与元素截图的调用形状。其他通用 matcher 先保留，避免引入大型条件类型 |
| `.not` | 每读取一次翻转比较结果。参数、采集和解码错误仍传播 | 保留一条总说明，删去各 matcher 中重复的通则 |
| `toBe` | Object.is，能区分 -0/+0；原生包装对象比较 JS 引用 | 保留，跨桥对象比较建议先提取业务标识 |
| `toEqual` | 比较约定中的无环 JSON 数据；actual 未受类型约束，实现枚举对象自有键且不校验原型，两种不同的空键对象可能判等 | 对外明确支持域。是否增加运行时输入校验单独决定；不要让用户误以为任意对象均可深比较 |
| `toBeGreaterThan` | 两边均须有限数字，严格大于 | 与以下三项共用数值规则，保留独立名称 |
| `toBeGreaterThanOrEqual` | 同一校验，边界相等通过 | 注释写清包含边界即可 |
| `toBeLessThan` | 同一校验，严格小于 | 无需复制类型转换说明 |
| `toBeLessThanOrEqual` | 同一校验，边界相等通过 | 四项共同指出非有限数抛 TypeError，使用 .not 也一样 |
| `toMatch` | actual 要求字符串、expected 要求 RegExp；复制正则后匹配，不改变调用者的 lastIndex，也不从该 lastIndex 开始 | 补“从新正则的初始位置匹配”，其余签名可保留 |
| `toContain` | 字符串要求 expected 也是字符串；数组使用 includes，对对象比较引用 | 加一对字符串与数组例子。字符串加非字符串是参数错误 |
| `toMatchElementScreenshot` | 需要 UI target 和已存在的 Host baseline；运行时缺少 target 抛错。Android 示例的裸 123 很容易被当成通用有效 ID | 使用 Android 的 R.id 和 iOS 的 identifier 作例。把两种截图 matcher 的公共 options 合并成一个命名类型 |
| `toMatchWindowScreenshot` | 对 actual 要求严格等于 undefined。尺寸不同判比较失败，采集/读取失败则抛错，.not 只反转前者 | 示例使用 `expect()`，将 baseline 路径、像素差比例、阈值和异常规则移至共用注释。maxDiffPixelRatio 是允许不同的像素比例，与比较器的单像素阈值不同 |

## 数据类型与声明组织

| 类型或返回结构 | 建议 |
|---|---|
| AndroidResourceId、两端 UiPath | 保留非空元组。Android 字符串资源名、Android 数字 ID、iOS 裸 identifier 的含义各用一个真实风格的示例；不可把接受任意 number 理解为 0 或小数合法 |
| InputResult、WaitResult、InspectResult、TestReport | 建议各平台文件头加四行返回值索引。输入/等待检查 `ok`；UI 查询直接得到值；观察可能带失败和部分数据；测试失败通常体现在报告。调用 exec 时再区分外层 CLI 的 ok 与脚本返回值内的 ok |
| MethodRecord、CodeRecord、LogRecord | 三者的 ID 不能互换。解释 durationMs 可空、timestamp 是记录时间、threadName 可空；方法观察的 enter/leave 字段受回调配置影响。Android 日志 level 有后备字符串，iOS level 可空，保留现有开放类型 |
| 两端 UITreeNode、UIRect、UILocalLayout、UIRelativeLayout、UIScreenshot | 同形矩形保留简单对象；用字段注释确定参照空间与单位。截图的 filePath 为 Host 路径，返回值不含原生对象；树的 target 是进程内对象。即使都来自 inspect.ui，跨 exec 的使用方式也不同 |
| TestReference、TestResult、TestFailure、TestSelection | selection 的“单个 test 需要 describe”联合类型有实际价值。report 中 `errors[]` 的 phase 可区分 setup/body/cleanup；actual/expected 是显示字符串。保留这些区分，不再为每个状态新建接口 |
| 两端 UiWaitState、LogMethodWatcher；iOS 两套 JSON 值类型 | 前两项目前是直接别名；iOSJsonValue 和 IOSTestJsonValue 递归形状重复。内部签名可指向同一基础类型，已有公共名字保留为兼容别名。先减少重复维护，再决定是否弃用名称 |

## 建议的落地次序

1. 先修能用编译器验证的调用形状。在现有双端声明测试中加入正例（联合目标）和负例（空 override、错误截图 matcher），同时保留合法旧调用。对 describe 另加 runner 行为测试。
2. 接着修会改变调用策略的注释。优先处理 SDK 与 CLI 的超时边界、原生对象与 Host JSON、缺失与隐藏、iOS 的 pt/px、截图文件归属。以能独立运行的最小例子替换普通赋值例子。
3. 最后去重。每端继续独立交付一个声明入口；先合并文件内共享的目标、清理函数、截图选项和公共注释。跨平台复用优先靠共享实现和契约测试，保留类型文件的单独可读性，无需为减少行数引入生成器。
