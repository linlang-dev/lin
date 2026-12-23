# Lin 迭代路线图

本文件是 Lin 的唯一进度清单。**只维护阶段勾选与当前焦点，不写按提交堆积的过程日记。**

当前阶段：**M8/M9 核心项已完成，`0.20.0` `core/` & `std/` 全面重整收口完成（`core.{ffi,alloc,sort}` 分层、纯 HTTP/1.1 `std.http`、`runtime/hot/` VM 隔离、`std.json` `Map`+严格校验、`List.Pop -> ?T` 与全标准库契约统一）**

## M1：最小可运行闭环

目标：跑通 `Lexer → Parser → Sem → Typed IR → C17 + Mark-Sweep GC`，能够编译并执行真实 `.lin` 程序。

- [x] 实现精简 `lexer` / `token` / `source` / `diag`
- [x] 移植并精简 `ast` / `parser`（按 `docs/spec.md` 删去旧借用/CTFE/多轨持有语法，保留 `@Attr`、`*T`、`defer`、lambda）
- [x] 实现基础 `sem`（符号解析 + 基础类型检查：标量、函数、控制流、`struct`、`*T`、`var`、`defer`、结构 `==`）
- [x] 实现单层 `ir`（极简 Typed IR）
- [x] 实现 `cgen`（C17 代码生成）与极简自研 Mark-Sweep GC Runtime
- [x] 打通 `lin build` / `lin run` / `lin check` 与端到端 `.lin` 黄金测试（`just check` < 10 秒）

## M2：现代类型系统与泛型

目标：完整支持应用级核心类型特性与多文件包组织，并保持声明处单次泛型检查。

- [x] `enum`（ADT）与穷尽 `match` 模式匹配
- [x] `trait`、`def`、`where` 约束与 `dyn Trait` 动态分派
- [x] 声明式 `[T]` 泛型（泛型类型、泛型函数、泛型方法；声明处单次检查）
- [x] 闭包自动捕获与 trailing lambda
- [x] 多文件包、`import`、`package` 可见性与模块成员
- [x] `lin fmt` 与 `lin test`（`@Test` 发现与运行）

## M3：实用标准库与运行时元数据

目标：具备编写真实 CLI / 解析器 / 服务工具的标准库能力。

- [x] `Option[T]`、`Result[T, E]`、`String`、`StringBuilder`
- [x] `List[T]`、`Map[K, V]`、`Set[T]`
- [x] 文件 / 进程 / 环境变量 / 标准 I/O 与错误传播
- [x] 极简只读 `TypeInfo`（`std.reflect`）与通用格式化打印
- [x] 基础并发原语：`Mutex[T]`
- [x] 扩展并发原语：`Task` / `Channel[T]`
- [x] 用 Lin 编写并运行一个真实 CLI 工具作为阶段验收

## M4：Source Generator 编译器插件

目标：建立不污染核心类型检查器的现代元编程生态。

- [x] 暴露只读结构化语义模型接口（类型、字段、方法、`@Attr`）
- [x] 实现 `lin gen` 插件调度与生成源码并入编译管线
- [x] 使用插件实现 `@Serialize`（零反射 JSON 编解码）端到端验收

## M5：自举（Stage 1 → Stage 2）

目标：用 Lin 编写 Lin 编译器，完成自举闭环。

- [x] 用 Lin 实现前端（Lexer / Parser / AST）
- [x] 用 Lin 实现语义分析与单层 Typed IR
- [x] 用 Lin 实现 C17 后端与 CLI
- [x] Stage 1 编译 Stage 2，并通过全套端到端 `.lin` 语料等价性验收
- [x] 工程基础设施：`lin.toml`（单包 + `[workspace]`）、`std.testing`、`@Bench`、内置 `lin lsp` 与 VS Code 插件

## M6：实用生态、底层能力与原生交叉编译

目标：补齐实用标准库，引入显式隔离的底层能力，为纯 Lin Runtime 与零外部工具链跨平台交叉编译铺路。

- [x] 高频标准库扩充（`std.strings`、`std.time`、`std.net` 等）
- [x] 底层逃生舱：`*T`、`unsafe { ... }`、`Pin`、`@NoGC`、`@Extern`/`@ReprC` 与内嵌 `asm`
- [x] 用纯 Lin 重写 Runtime（Mark-Sweep GC / 并发 / OS 适配）
- [x] 语言表面补齐与语法闭环（`?T`/`T ! E`/`?.`/`?[i]`/`??`/`try`、`_ =`、上下文 `type`/`internal`、`import { A as B }`、`label: for`、`///`/`//!`、`b'...'`/`b"..."`、`.0.1` 拆分、`Array`/`Slice` `[a..b]`、`box` 托管分配与 `unsafe &`/`*` 指针运算）
- [x] 模式匹配、解构与安全边界闭环（`match` 穷尽性/`|`/`if` 守卫/序列模式、`if let`/`for let`、`let` 解构、`for` 扩充与栈源 `Slice` 不逃逸校验）
- [x] 泛型、`Trait` 与运算符闭合（有限制泛型 Trait、`def[T]` 闭环、方法完整性校验与默认方法、`Func(var T)`、同类型运算符 Trait、`enum(Int)`、`def const`、`@When def` 与 `@Attribute` `targets`）
- [x] 标准库与并发原语升级（`Hash`/`Close` 实装、`Seq[T]`、`MutSeq[T]`、`Once[T]`、`std.alloc`、`spawn -> Task[T]`、`Sender`/`Receiver`/`Channel` 与 `<-` / `TryRecv` / `TrySend`）
- [x] 多路通道选择 `select`（C17/Native 双端支持与条件变量阻塞唤醒）及 Windows 默认 `--native` 主力链路切换（C17 冻结为冷启动种子及 Unix 过渡回退）
- [x] Go 式非分代并发三色 GC（精确 RBP Stack Map + Safepoint、Size-Class Span / 3 级 `PageMap`、混合写屏障）与基于 `Coro/Worker/RunQ` 的基础 M:N 协程调度器（Windows x86_64 / Linux x86_64，含按需扩栈与每协程状态隔离）
- [x] Linux x86_64 Native ELF64 后端与跨平台交叉编译（`--target windows-x64|linux-x64`、System V AMD64 ABI、零 gcc/ld 内存直出动态 ELF64、`mmap`/`pthread` 并发 GC 与 M:N 调度适配、Linux 默认 `--native` 切换与自举不动点）
- [x] 调度器进阶：Timer 最小堆（`std.time.SleepMillis`/`SleepNanos`）、零 `sysmon` 异步 Netpoller（Windows `IOCP` + Linux `epoll` 接入 `std.net` 与读写超时）、阻塞调用 `RunQ` 移交与空闲 `Worker` 池，以及 `std.runtime`（`Yield`、`WaitSlot`、`Blocking`）
- [x] Native WASM32 后端（`--target wasm32-wasi` 与 `--target wasm32-none`，零外部工具链直出 `.wasm`、纯 Lin 运行时接入、`dyn Trait`、`defer`、`call_indirect` 与 `lin test --target wasm32-wasi`）及无服务器浏览器 Playground（自举编译器直出 `site/lin-compiler.wasm` 与在线 `Run` 执行）
- [x] Native ARM64 全平台满血运行时与自举（`--target aarch64-linux` ELF64、`--target aarch64-macos` 16KB 页对齐 Mach-O 64 + `LC_DYLD_INFO_ONLY` + Ad-hoc SHA-256 签名、`--target aarch64-windows` PE64；完整接入并发三色 GC 栈图、ARM64 `ctx_switch`/原子操作/TLS、vreg 栈槽复用、macOS `kqueue` 异步 Netpoller，以及 ARM64 自举不动点）
- [x] LSP 增强（跨文件跳转/引用/重命名/补全、`@When` 灰显）与包管理远端 Git 依赖及 `lin.lock` 锁定
- [x] 各平台 Native 性能优化（IR 常量折叠/代数化简/强度削减/叶子函数内联/不可达块裁剪，x86_64 与 ARM64 线性扫描寄存器分配）
- [x] 系统集成与可观测性（`--shared` 输出 `.dll`/`.so`/`.dylib` 共享库与 `@Export` 导出表、PC-to-Line 源码行号表与可读 `panic` 堆栈回溯、文件级 `@file:Attr` 与顶层 `@Attr { ... }` 统一属性分发）

## M7：工程体验、调试诊断与编译性能

目标：打通现代调试/诊断工具链并持续压缩编辑—编译—测试反馈周期，让大型项目、游戏与自举编译器本身都拥有一流开发体验。

- [x] 官方 Release 二进制自举切换与彻底移除 C17 后端（零外部工具链冷启动 + SHA-256 校验）
- [x] 现代 `lin test` 体验（多包并行调度 `-j`、内容寻址测试结果缓存 `(cached)`、点号模块/用例过滤、`--list`/`--fail-fast` 与单包 `-v` 实时流式输出）
- [x] 现代 `lin bench` 体验（预热 + 多轮统计采样 `Median`/`+/-`/`Mean`、GC 原生 `B/op` 与 `allocs/op`、`b.Run` 子基准、逐条实时流式对齐表 / Markdown / JSON 输出及 `--save`/`--compare` 基线对比）
- [x] 编译器报错源码片段、高亮诊断与基础 Warning 体系（上下文源码 + `^~~~` 标记、`WARN001` 不可达代码、`WARN002` 未使用局部变量及 `--deny-warnings`）
- [x] `lin doc` 文档生成工具（基于 `compiler/syntax` 将 `///`/`//!` 注释渲染为离线 HTML 与 Markdown API 文档，支持侧边栏与即时检索）
- [x] `unsafe` 底层体验优化（`unsafe` 内支持 `as` 裸指针/地址互转、指针 `+=`/`-=`、`VolatileRead`/`VolatileWrite` 及 `@file:NoGC` 整文件生效）
- [x] 高频基础库首批落地（`core/math` 无 GC 数学库、`std/rand` 确定性 PRNG、`std/encoding` Hex/Base64、`std/hash` CRC32/FNV-1a/SHA-256 与轻量 `std/http` 客户端/服务端）
- [x] 三端 DWARF 调试信息生成与 VS Code 调试集成（PE64 / ELF64 / Mach-O `__DWARF` 三端直出无重定位 DWARF v4、阶段 2 参数与局部变量 DIE `DW_OP_fbreg` 及 VS Code `gdb`/`lldb` 调试模板，实测 `gdb` 源码行断点、堆栈与参数变量通过）
- [x] 运行时性能与并发诊断工具链（`LIN_GCTRACE=1`、`LIN_HEAPPROF=<out.folded>`、`LIN_CPUPROF=<out.folded>`、`std.runtime.DumpTasks()` 以及 `--race` 并发数据竞争检测，支持 `Mutex`/`Channel` 同步纪元防误报）
- [x] 编译器子模块拆分与惯用 Lin 风格重构（收敛为单一 `compiler/lin.toml` 与 8 个严格单向依赖子模块：`target`、`manifest`、`dwarf`、`syntax`、`sem`、`ir`、`backend`、`tools`，并支持跨文件 `def Type` 分片与子模块秒级单测）
- [x] 包级增量编译缓存（`lin build` / `lin run` 接入 128-bit 内容寻址产物缓存 `.lin/cache/build/` 与 `--no-cache`，未改动目标命中缓存秒级复用）
- [x] 编译器前后端编译提速（接入 `LIN_TIMING=1` 阶段剖析并消除 x86_64 `RecordCallSite` O(N*M) 扫描，x64 代码生成提速 4.8 倍）

## M8：无 GC / 无运行时嵌入式、多端拓展与生态

目标：在不破坏默认构建极简二进制与零额外代价的前提下，拓展底层嵌入式、移动端原生库、包生态与客户端动态热更新场景。

- [x] `bare` 无运行时裸跑模式（阶段 1：三端 + WASM32 闭环：`lin.toml` `bare = true` / `unsafe = true` / `shared = true`、`@file:Unsafe`、`@file:Bare`、`@PanicHandler` 全模式钩子、语义期禁用 `Print`/`Println`（`SEM065`）、无运行时极简入口与 `Main` 同步退化、`--bare`、`core.mem`/`core.bits`/`core.fmt` 与 `lin init --bare`）
- [x] 单片机裸机目标（阶段 2：RISC-V 32 `riscv32-none` RV32IMFD、RISC-V 64 `riscv64-none` RV64IMFD 与 ARM Cortex-M `thumbv7em-none` Thumb-2 + VFP 零外部工具链裸机后端，支持线性扫描寄存器分配、`lin.toml` `[memory]` 布局与 Flash/RAM 超限门禁、`--size-report` 体积与栈深报告、`--soft-float` 纯整数 IEEE-754 软浮点运行时、64 位整数与硬件浮点、静态数组/常量 `struct` `.rodata` 落盘、`@Section(".ramfunc")` RAM 执行段、`.data` 启动搬运、DCE 死函数裁剪、`@Interrupt`/`@Align`/`@Section`、`core.arch`/`core.mmio`/`core.sync`、ELF `.symtab`/语句级 `.debug_line` + `.bin` + `.hex` + `.uf2` 固件直出与 QEMU/GDB 实跑验证）
- [x] 移动端、FreeBSD、RV64、LoongArch64、静态库与 Linux 默认零 libc 静态模式（`aarch64-android`/`x86_64-android`、`aarch64-ohos`/`riscv64-ohos`/`loongarch64-ohos`、`aarch64-ios`/`aarch64-iossim`、`x86_64-freebsd`/`aarch64-freebsd`、`riscv64-linux`/`loongarch64-linux` 完整用户态与动态/静态库、全平台 `--static`/`static = true` `.a`/`.lib` 静态库直出，`x86_64-linux` / `aarch64-linux` / `riscv64-linux` / `loongarch64-linux` 默认零 libc 纯 syscall 静态 ELF64 与 `no_libc = true` / `--no-libc` 门禁）
- [x] 工程模板与静态包索引（`owner/name`、SemVer、`lin.lock`、`lin search/info/add/remove/fetch/update`、`lin publish` 与 Git 标签自动收录）
- [x] 可选 `--hot-update` 混合热更新模式（包级 `lin.toml` `hot_update = true` 开关、默认构建零开销；`lin build --hot-update --emit-meta` 基线快照与全非 bare 平台序言桩（x64/ARM64/RV64/LA64/WASM32/JS）、无 JIT `.lbc` 字节码解释器与 `lin patch` 差量补丁/ABI 静态校验、`std.hot` / C FFI 宿主入口、`OnReload` UI 刷新钩子与 `lin run --hot-update --watch`）
- [x] JavaScript（ES Module `.mjs`）后端（`--target js` / `js-web` / `js-none`，零外部工具链直出独立 ES Module，支持 `ArrayBuffer`/`DataView` 线性内存、`Number`（`Bool`/`I8..I32`/`U8..U32`/32 位指针与引用/`F32`/`F64`）+ `BigInt`（`I64`/`U64`）与 WASM32 同构 32 位原生指针 ABI、纯 Lin 运行时接入、`dyn Trait`、`defer`、闭包、`@Export` 命名导出、`@Extern` `globalThis` 宿主互操作及 `lin test --target js` 全量便携套件验证）

## M9：外部宿主嵌入、引擎绑定与第三方 Source Generator

目标：完善动态库在外部宿主（如 Godot GDExtension）中的生命周期、FFI 互操作、热更新安全与第三方纯 Lin 代码生成器生态。

- [x] 外部宿主运行时与 FFI 基础设施（DLL `DLL_PROCESS_DETACH` 卸载清理与线程安全、`std.ffi.GcHandle` 可释放 GC Root 句柄表、`OffsetOf[T]("field")` 编译期字段偏移原语，以及 C 宿主多线程/GC/`recover`/可空嵌套回调实测）
- [x] 动态库 `--hot-update` 宿主互操作验证（外部宿主加载 DLL、函数指针回调热更与并发切换安全回归）与 `@Serialize` 补全（`F32`/`F64`、JSON 字符串转义与 `FromJson`）
- [x] 第三方 Source Generator 插件体系（`lin.toml` `[[generators]]` `phase = "pre"` / `"sem"` 注册、`lin inspect --format json` 只读语义快照协议、`std.gen` SDK、内容寻址增量缓存、防递归保护、`build`/`check`/`test`/LSP 只读集成与源码行诊断回传）

## 后续规划

- [x] 包版本约束与依赖求解增强：支持复合区间约束（如 `>=1.2.0, <1.5.0`）、排除/跳过指定坏版本（如 `!=1.2.4`）、跨主版本（如 `^1.0.0 || ^2.0.0`），以及多包菱形依赖冲突的交集/回溯求解（如 PubGrub 或 MVS）
- [x] 内嵌汇编独立语法 `asm [(...)] { ... }` 与 `@Naked`：Phase 1 + `@Naked`（`asm` 硬关键字、花括号平衡原始文本块、受控指令表与 `.byte`/`.hword`/`.word`、迁移 `core.arch`、`@Naked` 零序言/尾声）；Phase 2（`${x}` 占位符、`x`/`var x`/`out x` 寄存器操作数分配与防循环覆盖加载、`"memory"`/`"cc"`/架构寄存器 clobber、callee-saved 自动保存恢复、`.Pure`/`.NoReturn` 选项，以及 x86_64/ARM64/RV64/LA64 寄存器与访存指令编码）
- [x] 高价值底层逃生舱补齐：`@Packed`（取消 `struct` 字段间 padding）、`@Used`（禁止 DCE 裁剪未直接引用的全局/函数符号）、`@Union`（无标签联合体，读取字段须在 `unsafe` 内）、`core.mem.Uninit[T]()`（跳过大栈缓冲清零，`unsafe` 且仅限不含 GC 指针的纯值类型）、`core.mem.ReadUnaligned`/`WriteUnaligned` 与 `core.mem.BitCast[To, From]`（编译期校验等宽按位重解释）
- [x] 按需底层提示与属性：`@Weak`（弱符号，裸机 ELF `STB_WEAK`）、`@Cold`（冷路径提示，与 `@Inline` 对称）、`unsafe Unreachable()`、`@Extern(..., abi: "...")` / `@Export(..., abi: "...")` 跨 ABI 调用约定（`win64` / `sysv64` / `c`，x86_64 自动处理 Win64 ↔ SysV64 传参、shadow 栈帧与 `RSI`/`RDI`/`XMM6..15` 保存恢复）
- [x] 64 位 UEFI 与裸机内核目标：`x86_64-uefi` / `aarch64-uefi` / `riscv64-uefi` / `loongarch64-uefi`（`--bare` 零运行时直出 PE32+ `.efi`，Subsystem=10 无 DLL 导入表、`efi_main` 入口，`x86_64` 默认 `win64` ABI，附 `examples/uefi_hello`）与 `x86_64-none` / `aarch64-none` / `riscv64-none` / `loongarch64-none`（64 位纯裸机静态 ELF64 内核产物）
- [x] 诊断体系统一（纯英文 + 稳定分层诊断码）：补齐 `LEX` / `SYN` / `BE` / `IR` / `PKG` 诊断码前缀并统一为 `error[CODE]: <English message>`，将 `syntax` / `sem` / `manifest` 报错全部切换为纯英文（消除中英混杂），更新 `spec.md` / `spec.en.md` 附录与测试断言
- [x] 运行时 CPU 特性检测与高级硬件指令加速（独立里程碑）：新增零 GC `core.cpu` 运行时 CPU 特性探测（x86_64 `CPUID`+`XGETBV`、ARM64 `AT_HWCAP`/`sysctlbyname`/`IsProcessorFeaturePresent`）与 `--cpu` 目标基线开关（`baseline`/`x86-64-v2`/`x86-64-v3`/`armv8.1-a`/`armv8.2-a-crypto`）；后端补齐无分支选择（`core.bits.SelectI64/U64` `CMOVNE`/`CSEL`）、位操作硬件下沉（`POPCNT`/`LZCNT`/`TZCNT`/`BSWAP`/`CNT+ADDV`/`CLZ`/`RBIT`/`REV`）、硬件浮点（`core.math.Fma/Fma32` `FMA3`/`FMADD`、`Trunc`/`Floor`/`Ceil` `ROUNDSD`/`FRINT*`）与高精度周期计数/硬件熵（`core.arch.CycleCounter` `RDTSC`/`CNTVCT_EL0`、`HardwareRandom64` `RDRAND`/`RNDR`）；实现 256-bit SIMD（`core.simd` `F32x8`/`F64x4`/`I32x8`/`U8x32` AVX2+FMA3 下沉与 ARM64/WASM 双 128-bit 展开）及硬件 `CRC32C`（接入 `std.hash.Crc32c`）、`PCLMULQDQ`/`PMULL`、`AES-NI` / ARMv8 AES 与 `SHA-NI` / ARMv8 SHA-256（`Sha256CompressBlock` 接入 `std.hash.Sha256`）
- [x] 32 位目标原生指针与 `ISize`/`USize` 宽度布局收口（独立里程碑）：Phase 1 将 `ISize`/`USize`/`CSize`/`CSSize` 收口为 4 字节 `.I32`/`.U32`；Phase 2 将 32 位目标（`wasm32`/`js`/`riscv32`/`thumbv7em`）的裸指针 `*T`、托管引用 `^T`、`CFunc`、`AtomicPtr`、`var` 参数（4B）、闭包/接口胖指针 `{fn,env}`/`{data,vtable}`（8B）、vtable 槽与 `String`/`Slice`（4B data + 4B pad + 8B len = 16B）在 IR、WASM32（原生 `i32` 地址）、JS（原生 `Number` 地址）、RV32/Cortex-M 与 `runtime/hot` VM 全链路收口，并清理 `core/{mem,math}` 中的 `USIZE_MAX` 过渡 `@When` 补丁
- [x] `core/` 与 `std/` 条件编译 `@When` 瘦身与平台分层收口：使用 `@When(...) { ... }` 顶层注解组并按 `std/process`、`std/net` 范式拆分平台子文件（收口 `core/arch/arch.lin`、`std/{fs,os,net/dns,time,runtime/gc,rand,ffi,hot,process}` 等高频文件，全量 `core/`+`std/` 正式源码行内 `@When` 减少 80%+）
- [x] `std/` 扩展方法风格统一与 API 划界规范：将「语义归属权 / 主语不对称性 / 符号习惯 / 单一主扩展源且绝不双轨」4 原则写入 `docs/decisions.md`；编译器补齐 `Slice[T]`（`where T: Eq`）原生值语义 `==`/`!=`/`Eq`（`Slice[U8]` 复用 `lin_str_eq` 快路径）；将 `std.bytes` 的 12 个主语字节切片算法（`IndexOf`/`LastIndexOf`/`Contains`/`StartsWith`/`EndsWith`/`Split`/`Trim*`/`Repeat`）迁移为 `def Slice[U8]` 扩展方法、移除 `bytes.Equal`、保留对称聚合函数 `bytes.Join`，并完成全量 `core/`/`std/` 横向排查（不保留同义双轨）
- [x] `prelude.lin` 编译器单一事实源（SSOT）：通过 `core/prelude_source.lin` 与 `std/prelude_source.lin` 使用 `@Embed("prelude/prelude.lin")` 零副本嵌入 `core/prelude/prelude.lin` 与 `std/prelude/prelude.lin`，在 `compiler/sem/sem_prelude_ssot.lin` 中解析 AST 构建惰性缓存索引，直接驱动 `sem_types`（内置枚举与 Trait 声明注册）和 `sem_resolve`（内置类型 Trait 实现与主方法签名查询），取代手写白名单并确保文档声明与编译器语义物理同源
- [x] `0.20.0` 升级 stage0 后的自举解耦与 Wave 6 `@Intrinsic` 落地：解除 `0.19.4` 自举约束后，① 将 `std.fs`（`File.Read`/`Write`）、`std.os`（`Stdin`/`Stdout`/`Stderr`）与 `std.process`（`ReadHandleAll`/`ReadFdAll`）统一迁至 `fixed (slice)` + `unsafe List.SetLen` 实现 syscall 级真 0 拷贝，并移除 Windows `PeekNamedPipe`+`Sleep` 临时绕过；② `std.path` 及 `std/{strings,json,http,io,process,fs,runtime,gen}` 全面启用 `StringBuilder.WithCapacity` 预分配；③ `std.strings` 的 `ISize.Parse`/`USize.Parse` 直接使用内置 `ISize.MIN`/`ISize.MAX`/`USize.MAX` 并删除顶层位宽 `@When` 常量；④ `std/{ffi,hot,sync,process}` 落地 `Mutex.With[R]` 直接返回值消除外层 `box` 包装，全量 `std/` 与 `compiler/` 将 `buf[0..buf.Len()]` 迁至 `.AsSlice()` 并采用 `.IsEmpty()` / `List.WithCapacity`；⑤ `LoadOrBuildNativeRtIr` 与 `frontend_test` 改为动态目录加载 `runtime/native/*.lin`（字典序稳定排序、过滤 `*_test.lin` 与按需门控 `native_linux_sys.lin`）
- [x] 升级 stage0 后拆分 `runtime/native/` 平台子文件：依托动态目录加载 `runtime/native/*.lin`，将 `runtime/native/native_{gc,sched,netpoll}.lin` 按平台拆分为 `native_gc_{windows,unix}.lin`、`native_sched_{windows,unix}.lin` 与 `native_netpoll_{windows,linux,macos}.lin`（采用 `@file:When(...)`），彻底收口运行时条件编译
- [x] 纯 Lin `std.crypto` 与原生 TLS 1.3：提供零外部依赖的现代密码学原语（`std.crypto`：SHA-256/384/512、HMAC/HKDF、硬件加速 AES-128/256-GCM、ChaCha20-Poly1305、X25519、Ed25519、BigUint/RSA PKCS#1 v1.5 & PSS、ECDSA P-256/P-384、ASN.1 DER/PEM、X.509 证书链校验）与原生 TLS 1.3 客户端（`std.tls`：RFC 8446 握手与记录层、Windows `crypt32` / Unix PEM 系统根证书加载），并接入 `std.http` 实现零 `curl` 依赖的原生 HTTPS
- [x] 全局工具安装（`lin install` / `lin uninstall`）与共享源码缓存：支持 `lin install .` / `--path`、`owner/name[@ver]`、`--git` 与 `lin.toml` `[[bin]]` 多命令声明将可执行包编译安装至 `~/.lin/bin/`（保护保留名 `lin`，复用 Windows 原子替换逻辑，并通过 `~/.lin/installed.json` 支撑 `--list`、`--force` 冲突检测与干净卸载）；新增 `~/.lin/cache/pkg/<owner>/<name>/<rev>/` 全局不可变源码缓存供项目依赖（`add`/`fetch`）与 `lin install` 共同复用（支持离线构建）
- [x] CLI 工程诊断与依赖可观测性（`lin tree` & `lin doctor`）：`lin tree` 打印工程/workspace 完整依赖树（版本、来源 `index`/`git`/`path` 及各包 `lin` 版本约束，便于定位传递依赖与 `PKG010` 冲突）；`lin doctor` 一键输出本机工具链、`$LIN_HOME`、`toolchains`、系统 `git`/`curl`/QEMU/交叉 sysroot 与代理环境诊断信息
- [x] 运行时内部符号命名空间隔离：为 `runtime/*.lin` 非 `@Export` 的内部函数、全局变量与 vtable 生成独立前缀（`__lin_rt_int_`）并重写全部内部 IR 引用，同时在原生/WASM/JS 后端合并符号表阶段通过 `CheckDuplicateIrSymbols` 检测重复强符号定义（报 `BE001`），从根源杜绝用户根模块或 `lin test` 被测包与运行时私有函数（如 `WinUtf8ToWide`、`GcAllocRaw`）静默撞名覆盖
- [x] 自动结构化 `Hash`、`DebugString(x)` 与轻量 `@Derive(.Ord, .ToString)`：① 扩展编译器按需结构化 `Hash` 至所有未自定义 `Eq` 且字段均满足 `Hash` 的 `struct`/`enum`（保障 `a == b => a.Hash() == b.Hash()` 一致性，零未用代码膨胀）；② 提供编译器内置按需调试格式化原语 `DebugString(x)`（任意类型免 `ToString` 直接递归展开调试输出）；③ 在保持 `struct` 语法不变的前提下，支持 `@Attribute` 尾字段为 `Slice[T]` 时的位置实参展平，并落地 `@Derive(.Ord, .ToString)`（兼容 `@Derive([.Ord, .ToString])`，其余业务派生继续由 `std.gen` 承担）
