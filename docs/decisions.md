# Lin 设计决策与否决记录

本文件以极简条目记录 Lin 语言的核心取舍、已移除语法与被否决方案（**Why**），与 [spec.md](spec.md) 中“当前生效的语言规则（**What**）”分离维护。

- **收录原则**：仅记录反直觉、易被反复重提或影响语言边界的决定；显而易见的设计不收录。
- **格式约定**：每条尽量控制在 1 行内；详细实现见 [architecture.md](architecture.md)，过程历史见 Git 提交记录。

## 1. 硬红线与元编程

| 决定 | 否决 / 移除方案 | 核心理由 |
|---|---|---|
| 拒绝类型级任意计算 | 泛型 = CTFE indexer、`Type` 一等值、HKT、DT、`where for` 量词、全功能 CTFE | 保持局部可判定、单次检查与极快编译速度，避免编译期求值黑洞 |
| 无复杂函数重载 | 基于返回类型或嵌套闭包的重载求解 | 避免指数级候选回溯；多态统一通过接收者方法与 `trait` 分派表达 |
| 元编程采用独立子进程 Source Generator | 宏系统、全功能 CTFE、重型运行时反射（`std.reflect`） | 零运行时反射开销、零编译器 ABI 耦合、支持交叉编译；拒绝第三方脚本以保持确定性构建 |
| 仅提供 `TypeName[T]()` / `TypeId[T]()` | 字段级运行时反射元数据表 | 满足类型擦除与 `dyn.Downcast[T]()` 即可，调试与序列化交由 `ToString`、`${...}` 与 `@serde.Serializable` |
| 全平台纯 Native 后端 | C17 后端、多套内部 schema 并存 | 零外部工具链依赖（无 gcc / 外部 linker），简化维护并保证确定性输出与自举不动点 |
| 5 个正交目标能力位（`GC`/`FS`/`PROCESS`/`NET`/`THREADS`） | 粗粒度 `HAS_OS_IO` 捆绑线程/网络/文件，或 20+ 细碎开关；空壳 `js-node` 目标；为缺失 OS 能力做虚假运行时桩 | 精确区分完整 OS、单线程宿主（`wasm32-wasi`）、纯沙箱（`js-none`/`wasm32-none`）与裸机；仅对语义等价的纯计算/单线程锁做软实现，缺失能力在编译期以 `SEM065` 拦截 |
| 编译器诊断统一纯英文 + 稳定分层诊断码 | 编译器内建中英双语翻译表 / 无诊断码自由文本 / 中英混杂报错 | 避免双语文案同步与结构化模板维护负担，利于全球搜索与 AI 排错；双语解释下沉至文档站，测试按诊断码断言而非自然语言文案 |
| 优化档位统一用 `--opt=default\|speed\|size\|none` | `--release` / `-O0..-O3` / Debug-Release 双目录分裂 | 默认即 Go 风格“秒级编译 + 低开销高收益优化”，不踩默认未优化慢 10 倍的坑；`speed`/`size`/`none` 为后续重型优化、WASM/嵌入式压体积与调试预留正交入口 |

## 2. 内存模型与资源管理

| 决定 | 否决 / 移除方案 | 核心理由 |
|---|---|---|
| GC + 简单值语义 | `own`/`co`/`share`/`weak` 多轨所有权、`&T`/`&mut T` 借用返回、`from` 来源证明、原址部分析构、手动 Allocator Lease | 降低应用级开发心智负担，用并发 GC 物理消除悬垂指针与 UAF |
| 用 `defer` + `Close` 管理非内存资源 | RAII `Drop` 自动析构链 | 与 GC 心智一致，保持外部资源释放时机显式、无隐式析构开销与顺序陷阱 |
| 托管堆分配统一用 `box Expr` | 与 `.New()` 混用或安全世界保留一元 `&` | 消除值构造、取址与堆分配的语义混淆；安全世界不再存在裸取址 |
| 标准库容器为内部持有 GC 堆的轻量值句柄 | 外部手包 `box` 或 CoW（写时复制） | 赋值与传参自然呈现引用语义、无 CoW 隐藏拷贝陷阱，构造直接写 `List.New()` |
| `String` 不保证 `\0` 结尾 | 尾部补 NUL 或附带冗余 `heap` 字段 | 与 `Slice[U8]` 完全同构，子串切片 O(1) 零拷贝；`\0` 结尾 C API 显式用 `ToCString` |
| `fixed` 为词法级根保活作用域且不改变类型 | 独立 `Pinned[T]` 包装类型 / `pin` 关键字 | 配合 Go 式非移动 GC，职责正交、零堆分配、满足 `@NoGc`；避免与嵌入式引脚 `pin` 撞名（`0.16.0` 已移除 `pin` 别名） |
| 允许 `fixed (slice)` 与块内 `unsafe Slice[T].AsPtr()` | 禁止直接固定切片、或引入 `MutSlice[T]` / `ref struct` | 保持 `Slice[T]` 16 字节轻量化且兼容未来移动式 GC（GC 按内部指针追踪保活宿主对象），同时让 `std.net` 等以 `Slice[U8]` 为入参的 API 实现真正零拷贝写入 |
| 仅允许只读 `Slice[T]` | `MutSlice[T]`、带 `cap` 的可扩容切片 | 原地修改统一走 `trait MutSeq[T]`，避免视图类型双轨膨胀与别名复杂度 |
| 未初始化栈缓冲用 `unsafe mem.Uninit[T]()` 且仅限无 GC 指针类型 | `MaybeUninit[T]`、`ManuallyDrop[T]` 包装类型 | Lin 有 GC 且无 RAII `Drop`，限制不含 `^T` 即可防 GC 扫到垃圾指针，避免引入整套未初始化类型系统 |

## 3. 类型系统、泛型与 Trait

| 决定 | 否决 / 移除方案 | 核心理由 |
|---|---|---|
| `struct` + `enum` + `trait` + `^T` | `class` 与类继承 | 避免继承层次耦合与切片问题，数据与多态彻底正交 |
| 泛型参数 100% 不变（Invariant） | `in` / `out` 协变逆变、关联类型投影（`I::Item`） | 保持类型检查简单可预测，避免子类型与变型推断复杂度 |
| `where` 约束仅写在 `fun`/`def`/`trait`，多约束统一用 `&` | `struct`/`enum`/`alias` 带约束、`[T: A]` 内联约束、`+` 连接 | 简化类型构造与传递，约束只在真正使用能力的边界以单一语法声明 |
| 泛型声明处单次类型检查 | 每次实例化重跑函数体类型检查 | 保证编译期 O(1) 调用点实例化与清晰的泛型错误定位 |
| `def Type: Trait` 严格遵守孤儿规则 | 跨模块为外部类型实现外部 Trait、`def[T] T: MyTrait` 泛化覆盖 | 防止全局连贯性（coherence）冲突；局部扩展统一用作用域内 `def Type` |
| 匿名元组类型显式写 `struct(A, B)` | `(A, B)` 简写 | 与括号类型分组 `(T)` 彻底无歧义（如 `?(I64 ! String)`） |
| 具名空结构 `struct Empty {}` 需花括号 | `struct Empty;` 无花括号声明 | 与 `struct` 块语法统一；`struct()` / `struct{}` 匿名空结构归一化为 `Unit` |
| 独立新类型用单字段 `struct Path(String)` | 扩展 `alias Name = Target` 为不透明类型 | 保持 `alias` 纯透明（O(1) 展开、同 `TypeId`），概念单一 |
| `const` 数组长度仅支持字面量与简单四则折叠 | 通用 const generics | 满足定长栈数组 `Array[T, N]` 需求，避免引入类型级计算 |
| 仅开放固定签名内置运算符 Trait | 自定义 `Index` Trait、为 `Map` 提供 `m[k]` | 保持运算符语义可预测，避免 `m[k]` 引发缺失键 panic 或隐式插入歧义 |
| 位标志用 `struct Flags(U32)` + `def const` + 位运算 Trait | 复用 `enum` 表示位掩码 | 不破坏普通 `enum` 的互斥穷尽匹配语义 |
| 无载荷 `enum` 用 `FromRaw(n) -> ?E` 构造 | 整数 `as` 强转进 `enum` | 防止非法判别值破坏 `match` 穷尽性 |
| 用 `panic`/`recover` + `@NoReturn` 处理发散 | 一等底类型 `Never` / `!` 及全局子类型统一 | 避免引入全局子类型系统，局部发散识别即可让早退分支跳过合并 |
| `^T` 与 `*T` 禁止隐式/显式互转 | 允许裸指针与托管引用互转 | 严格隔离托管与非托管堆，杜绝伪造或悬垂 `^T` |
| 裸指针 `as` 与地址互转无需 `unsafe` | `as` 放 `unsafe` 内、`FromAddr`/`ToAddr`/`Cast` | 位模式转换本身不访存，内存风险统一收敛在解引用、下标与调用边界 |
| 禁止引入通用 `From[T]` 多实现转换 Trait | 类似 Rust `From`/`Into` | 可能失败的转换统一由标准库具名函数承担，减少隐式推断成本 |
| 语言表面只暴露 `^T` 与 `*T` | 暴露 `Ref[T]`/`Ptr[T]`/`Void`/`ConstPtr[T]` | 统一语法与诊断显示；C `void*` 对应 `*ffi.CVoid` / `*Unit` |
| 可空指针统一用 `?*T` / `?ffi.CFunc[F]` | `Ptr.Null()`、`Ptr.IsNull()`、`CFunc.Null()`、`CFunc.IsNull()` | 通过 8 字节空指针 Niche 做到零开销且 FFI-safe，消除空指针双轨 |
| 裸指针解引用复用 `.` 单层自动解引用 | `->` 运算符、`*T` 内置方法、`**T` 多层自动解引用 | 与 `^T` 体验对齐，`*T` 零方法彻底避免与结构体成员重名 |
| 统一集合字面量 `[...]` / `Array.Zero()` / `core.alloc` | `Array[T, N].Of(...)`、`Ptr.Of(...)`、`Ptr.Alloc`/`Ptr.Free` | 消除重复构造入口，明确托管与非托管堆分配职责 |
| 整数禁止 `as Bool` | C 风格真值隐式转换或 `x as Bool` | 要求显式写 `x != 0`，避免歧义 |

## 4. 语法、控制流与模块

| 决定 | 否决 / 移除方案 | 核心理由 |
|---|---|---|
| `{ ... }` 内换行/分号分隔，`(...)`/`[...]` 内逗号分隔 | `{ ... }` 内允许逗号 | 全语言分隔符规则唯一、无二义性，利于格式化与外部解析 |
| 值构造字面量统一用 `.{ ... }` / `.( ... )` | `struct{...}` / `struct(...)` 作为值表达式 | 与类型表达式清晰分离，支持 O(1) 期望类型贴合 |
| 非 trailing Lambda 统一用 `=>` 箭头形式 | 冗余的块 Lambda 双轨语法 | 减少同义语法，降低解析与阅读负担 |
| 不做函数参数默认值与具名实参 | Python/Kotlin 风格默认参数与关键字实参 | 保持调用点与函数类型签名简单，多选项统一用带默认值字段的 `struct` |
| 禁止隐式丢弃非 `Unit` 非发散返回值，显式写 `_ = expr` | 静默丢弃、`let _ = expr` | 防止漏处理错误或结果，且避免引入无意义的匿名绑定 |
| 通道阻塞收发统一用 `<-` 操作符 | 阻塞 `.Recv()` / `.Send()` 方法 | 仅保留非阻塞 `TryRecv`/`TrySend`，与 `select` 语法保持一致 |
| 模式与解构绑定保持不可变 | `if var`、`for var`、解构内部 `var` | 减少局部可变状态与语法变体 |
| `struct` 字段默认随宿主可变，不可变写 `let` | 字段显式写 `var`、语言级 `property` | 简化字段语法；封装演进通过私有字段 + `PascalCase` 方法表达 |
| 形参默认不可变，原位修改用 `var` 且调用点显式标 `var` | 形参显式写 `let`、调用点隐式传可变引用、普通函数 `out` 参数 | 在调用点一眼看出哪个实参会被修改；多返回与可失败语义已有 `struct(A, B)` 与 `?T`/`T ! E`，无需 `out` 与定态赋值分析 |
| 模块顶层禁止裸 `var` | 允许模块顶层裸可变全局变量 | 并发安全全局用 `let` + 同步类型；普通全局可变状态必须显式 `unsafe var` |
| 仅支持命名空间导入与显式选择性导入 | 通配符 `import *`、`pub import` 重导出 | 保持依赖来源显式、可静态追踪且无名称污染 |
| 目录即模块，源文件无模块头声明 | 每文件重复写 `package` / `module` 声明（Go/Java 风格） | 减少样板代码，目录结构即模块边界；包由 `lin.toml` 独立描述 |
| 字符串内插仅识别 `${expr}` | 劫持裸 `$var` | `"$100"` / `"$HOME"` 可直接按字面保留，减少转义噪音 |
| 进制前缀严格小写 `0b`/`0o`/`0x` | 允许大写 `0O` 等 | 避免 `0O` 与 `00` 的视觉混淆 |
| `@Test` / `@Bench` 仅凭注解发现 | 强制 `Test*` / `Bench*` 函数名前缀 | 测试命名更自由，与 `@Attr` 体系一致 |
| `asm` 为硬关键字，采用 `asm [(...)] { raw_body }` 块语法与受控后端查表 | 上下文关键字 `asm`、GCC `=&r` 约束串、寄存器 `enum`、全功能内置汇编器、`asm goto`、C 式位域 | Lexer 需无歧义切入花括号平衡 raw block（防 `#1`/`$a0` 与跨平台 `@When` 词法失败）；寄存器用字符串字面量避免 400+ 枚举膨胀，固定选项用 `.Pure`/`.NoReturn`；`out` 仅限 `asm(...)` 内上下文且默认不复用输入寄存器（安全优先） |

## 5. 库分层与标准库（core / std / grove）

### 三层划分与准入规范

未来新增模块或 API 时，必须先按依赖边界与演化节奏判定归属：

| 层级 | 依赖边界 | 准入标准 | 演化节奏 |
|---|---|---|---|
| **`core`** | **零运行时、零 GC**（须直接兼容 `--bare` 裸机） | 贴近语言/硬件的底层原语与无运行时基础能力（内存、位运算、原子、SIMD、CPU 特性/硬件加密原语、MMIO、数学、基础 ABI/分配/排序等），作为 `std` 与裸机的共同底座 | 最底层、极稳定 |
| **`std`** | **可依赖编译器、运行时或 OS**（GC、调度器、系统调用） | 仅收录两类：① 必须由编译器、运行时或硬件/OS 支持才能实现、纯 Lin 社区库无法独立解决的必要能力（含 `crypto`、`tls` 系统根证书与传输底座）；② 极其通用、语义已定型的跨平台基础接口（如 `fs`/`net`/`io`/`sync`/`process`/`time`/`strings`/`json`/`http`/`testing`） | 随编译器发布，保持克制、变化弱 |
| **`grove`（及社区包）** | **纯 Lin、独立于编译器发版** | 面向真实应用、以用户体验优先、覆盖面更广或领域偏好分化的高层能力（配置、CLI、日志、正则、WebSocket/gRPC/DB 协议、高级 TLS 网关特性、图像、日期时间、HTML/模板、归档等） | 快速迭代，按需引入 |

**核心判据**：凡是纯 Lin 社区包能够独立做好、且需求随业务快速演进的能力，**不进 `std`**；凡是需要硬件指令下沉、编译器/运行时内建支持或 `bare` 无运行时复用的底层原语，**由 `core` / `std` 承接并保持稳定**。

### 标准库设计决定

| 决定 | 否决 / 移除方案 | 核心理由 |
|---|---|---|
| `std.io.Reader` 采用 `List[U8]` 追加式 | `MutSlice[U8]` 覆盖式、`dyn MutSeq[U8]` 逐字节写入、每次返回新 `List[U8]` | 与只读 `Slice[U8]` 契约自洽，兼容 `dyn Reader`，且调用方可通过 `Clear()` 复用缓冲 |
| `std` 新契约使用结构化 `IoError` + `IoErrorKind` | 用 `String` 错误、`Bool` 或 `""` 吞错 | 支持调用方按 `kind` 精确 `match` 处理，同时保留 `ToString` 可读诊断 |
| `std` 长度/索引/计数统一 `I64` | 混用 `I32` / `USize` / `U64` | 配合严格显式数值转换规则与 `Len()`，避免调用点出现大量 `as` 转换 |
| 多选项 API 统一 `Foo` + `FooWith(cfg)` | 重载、长参数列表或 C 风格模式字符串（如 `"r+b"`） | 配合带默认值字段的 `struct` 与隐式 `.{ ... }` 字面量，保持签名清晰且类型安全 |
| 常规类型/包级函数去除模块前缀重复，仅 `*Error`/`*ErrorKind` 保留前缀 | 全库带模块前缀（`json.JsonValue`、`tls.TlsStream`）或去掉错误前缀 | 默认模块限定访问避免 `json.JsonValue` 啰嗦；错误类型常跨模块组合，保留前缀防撞名 |
| 纯数据配置结构体统一 `*Config`，有状态构建器才用 `*Builder` | `*Options`、`*ConfigBuilder` | Lin 原生支持字段默认值无需 Builder 包装，且避免 `*Options` 与核心类型 `Option[T]` 混淆 |
| `std.serde` 编解码器命名 `Encoder`/`Decoder`，底层流式读写命名 `Writer`/`Reader` | 底层流占用 `Encoder`/`Decoder` 而迫使 serde 适配器叫 `SerdeEncoder`/`SerdeDecoder` | 职责与命名严格对齐，既保留零 DOM/惰性跳过能力，又消除“两套 Encoder”困惑 |
| 基础 ABI、无托管分配与排序下沉至 `core.{ffi,alloc,sort}` | 将 `C*` 标量、`Allocator` 与排序绑定在带 GC 的 `std` 内 | 保证 `--bare` 裸机与 `@NoGc` 代码零依赖复用基础 ABI、固定缓冲分配与无闭包 Introsort |
| `core.sync` 保持 `var self`，`std.sync` 使用 `self` | 全部统一为 `self` 或 `var self` | `core.sync.{SpinLock,OnceFlag}` 为原地内嵌原子值类型，`var self` 防值拷贝锁失效；`std.sync.{Once,Lazy,RwLock}` 持有 `^T` 堆句柄，`self` 即可共享同步 |
| `List[T].Pop(var self) -> ?T` 返回可空类型 | 空列表 `Pop() -> T` 直接 `panic` | 与 `core.buf.FixedVec.Pop` 及集合安全查询语义一致，避免盲目出栈触发运行期崩溃 |
| `std.bytes` 保留并扩充为 `def Slice[U8]` 扩展算法、`bytes.Join` 与自动压缩 `Buffer` | 删除 `std.bytes`、顶层 `bytes.*` 包装函数或同义双轨 | 为字节切片提供与 `std.strings`（`def String`）对称的零拷贝扩展方法（判等由语言原生 `Slice[T]` 值语义 `==`/`Eq` 承担），并通过 `core.mem.Move` 控制缓冲内存上界 |
| 标准库方法 vs 顶层函数按 4 原则划界（语义归属权、主语不对称性、符号习惯、单一主扩展源且绝不双轨） | 全部堆成内置类型扩展方法（如 `4.2.Atan()`、`bs.Sha256()`）或全部退回顶层函数 | 固有操作归 `def Type`（每内置类型至多 1 个主扩展模块），外部协议/I/O、对称参数（`Join`/`Copy`/`Atan2`）与数学前缀算子（`math.*`）归模块自由函数，同一能力绝不保留双轨别名 |
| `std.json` 采用 `Map[String, Value]` 与默认严格校验 | `List[JsonEntry]`、允许重复键、宽松 UTF-8 与无深度上限 | `O(1)` 键查找且消除键序歧义；默认拒绝重复键、非法 UTF-8 与超深嵌套（`maxDepth = 128`），并统一复用 `core.math.ParseF64` |
| `std.crypto` 与 `std.tls` 进 `std`，边界限定为“硬件加速现代原语 + 纯 TLS 1.3 客户端与极简单证书服务端 + OS 原生根证书” | 将遗留/弱算法（MD5/SHA-1/CBC/DES）、演进期 PQC 草案（如 `X25519MLKEM768`）、TLS 1.2 兼容或企业级网关特性（SNI 多域动态选证、ACME、mTLS 策略引擎、Session Ticket 集群、0-RTT）塞进 `std`，或完全踢出 `std` | 密码学与 OS 根证书强依赖 `core.cpu` 硬件指令与平台 FFI（纯软社区实现性能低 5–20× 且难做到 Windows 开箱信任），放 `std` 提供快而稳的安全底座；精简单证书 TLS 1.3 服务端与 `std.http` 闭环，高频演进的网关与行业协议交由社区/`grove` 在官方底座上叠加、避免内耗 |
| `std.http` 收敛为纯 HTTP/1.1 栈（含连接池、SSE 与 Upgrade/Hijack 钩子），内置直连 `std.tls` 并保留 `Transport` 抽象 | 内置 `curl` 子进程 HTTPS、耦合 `std.runtime` pprof 接口或内置 WebSocket 等上层协议栈 | 消除外部进程依赖并开箱支持零依赖 HTTPS，以严格状态机防走私/注入；WebSocket/gRPC 等上层协议通过 Upgrade/Hijack 钩子交由社区/`grove` 独立演进 |
| `std` 不收 `cli`、`log`、`regex`（移除历史 `std.cli`/`std.log`） | 在标准库内维护半成品参数解析、日志框架或重型 Unicode 正则引擎 | 三者均不依赖编译器/硬件/OS 特殊支持，且风格偏好分化或需独立演进优化与 Unicode 码表；交由 `grove` 官方扩展库与社区包迭代，避开标准库 ABI 冻结与体积膨胀陷阱 |
