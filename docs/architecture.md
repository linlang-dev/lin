# Lin 编译器架构

Lin 编译器现已**完全自举**并彻底移除 C17 后端，全平台统一采用零外部工具链（零 gcc / 外部 linker / `codesign`）的 **33 目标**原生后端：**Windows x86_64 / ARM64 Native PE64**、**Linux / FreeBSD / NetBSD / Android / OHOS x86_64 / ARM64 / RISC-V 64 / LoongArch64 Native ELF64**（`x86_64-linux` / `aarch64-linux` / `riscv64-linux` / `loongarch64-linux` 默认零 libc 纯 syscall 静态 ELF64，并支持 `no_libc = true` / `--no-libc` 门禁）、**macOS / iOS / iOS Simulator ARM64 Native Mach-O 64**、**外部 PAL 自研 OS 静态库目标（`x86_64-custom` / `aarch64-custom`，单线程 GC + 非 `PT_TLS` + 12 符号 Tier 0 PAL `.a`）**、**WASM32 Native**、**JavaScript（ES Module `.mjs`）**、**4 架构 64 位 UEFI（`x86_64`/`aarch64`/`riscv64`/`loongarch64-uefi` PE32+ `.efi`）**、**64 位裸机内核 ELF64（`x86_64`/`aarch64`/`riscv64`/`loongarch64-none`）**、**RISC-V 32（RV32IM）** 与 **ARM Cortex-M（`thumbv7em-none` Thumb-2）** 裸机 ELF32 / raw `.bin`，全平台支持可执行文件、`--shared` / `shared = true` 动态库（`.dll`/`.so`/`.dylib`）与 `--static` / `static = true` 静态库（`.a`/`.lib`）直出。冷启动自举采用上一版官方 Release 原生二进制（经 SHA-256 校验，支持 `LIN_STAGE0` 离线覆盖）。

## 编译管线

```text
  .lin 源码（目录即模块）
     │
     ▼
  1. Syntax          (compiler/syntax/)
     │  词法、递归下降/Pratt 解析与扁平 AST（token / lexer / ast / parser）
     ▼
  2. Source Gen      (compiler/tools/gen.lin)
     │  只读消费声明 AST（如 @serde.Serializable），产出标准 .lin 源码并入管线
     ▼
  3. Sem & Check     (compiler/sem/)
     │  符号收集、类型推导、泛型单态化、Trait/dyn Trait 解析与语义诊断（CheckAll）
     ▼
  4. Typed IR        (compiler/ir/)
     │  布局计算、声明/语句/控制流降级与基础优化（IrProgram）
     ▼
  5. Backend         (compiler/backend/ + compiler/dwarf/ + compiler/target/)
     │  x86_64 / ARM64 / LoongArch64 / WASM32 / JS / RV32IM / RV64IM / Thumb-2 原生代码生成与内置 PE64 / ELF64 / Mach-O 64 / .a / .lib 链接器
     └─► 内存直出 .exe/.dll/.lib / ELF/.so/.a / Mach-O/.dylib/.a / .wasm / .mjs / MCU .elf+.bin + 纯 Lin runtime/
```

## 目录与模块职责

| 路径 | 职责 |
| --- | --- |
| `compiler/` | 单包（`compiler/lin.toml`）分层自举编译器：`main.lin`（入口）、`wasm_playground.lin`（WASM32 浏览器入口）及 12 个单向依赖子模块：`diag/`（零依赖结构化 `Diagnostic`、`DiagCode`、紧凑 `Span` 与 JSON/文本格式化）、`target/`、`manifest/`（清单、SemVer、索引与 Git 锁定，宿主端负责发布）、`dwarf/`、`syntax/`、`sem/`、`ir/`（含 `ir_sanitize.lin` `--memcheck`/`--ubsan`/`--race` 插桩与三档 IR 优化差分 fuzz）、`driver/`（`.lmod`/`.lgraph` 模块级增量 DAG 驱动、加载与审计）、`cli/`（子命令、测试/基准/Fuzz V2 引擎调度器与 `--pgo` 入口）、`hot/`（`.lbc` 字节码、基线快照、离线测试 VM 与 ABI 校验）、`backend/`、`tools/`（`fmt`、`fix`、`lint`、`doc`、`gen`、`lsp`、`inspect`、`llms`、`mcp`、`semver_check`、`spec`），另设 `e2e/` 端到端回归测试 |
| `core/` | 纯 Lin 无 GC / 零 OS 基础库（`core/lin.toml`，`bare = true`：`core.prelude`、`core.ffi`、`core.alloc`、`core.sort`、`core.math`、`core.mem`、`core.bits`、`core.simd`、`core.fmt`、`core.buf`、`core.embed`、`core.arch`、`core.cpu`、`core.atomic`、`core.audit`、`core.mmio`、`core.sync`、`core.hint`） |
| `runtime/` | 纯 Lin 核心运行时（`runtime/*.lin` + `runtime/native/*.lin` + `runtime/pal/` 双层 PAL 契约与表驱动 Unix 布局 + `runtime/wasm/*.lin`，以及仅在 `--hot-update` 时并入用户 IR 的 `runtime/hot/*.lin` RCU 字节码 VM；移植指南见 `docs/porting-new-os.md`） |
| `std/` | 纯 Lin 标准库模块（`std/lin.toml`：`std.prelude`、`std.io`、`std.bytes`、`std.strings`、`std.path`、`std.fs`、`std.os`、`std.process`、`std.crypto`、`std.tls`、`std.net`、`std.http`、`std.json`、`std.serde`、`std.encoding`、`std.hash`、`std.rand`、`std.sync`、`std.time`、`std.runtime`、`std.ffi`、`std.hot`、`std.gen`、`std.testing`） |
| `tests/` | 端到端核心语言回归测试套件（由 `lin test tests` 驱动） |

## 并发三色 GC、M:N 调度器与 `bare` 无运行时架构

- **并发三色标记-清除 GC（`runtime/native/native_gc*.lin`）**：基于 `.rdata` 精确栈图（**StackMap V2** `"LSM2"` 紧凑编码：8B 槽位位图 / 稀疏 delta-varint / 未对齐字节偏移三模式 + 跨函数去重，`compiler/backend/natcore/natcore_shared.lin`）与循环 Safepoint 精准追踪托管引用根；采用 Size-Class 8KB Span 分页（Unix `mmap` 按 8KB 对齐）+ 3 级 48-bit `PageMap` 位图回收，支持**空闲 Span 物理页回收（Scavenge）与 `LIN_MEMLIMIT` 软内存上限**，配合混合写屏障、阻塞系统调用停顿与后台并发标记线程（Windows Event / POSIX `pthread_cond`）；`fixed` 保持为词法 Keep-Alive 根保活作用域（不做分代写屏障与并发搬迁压缩）。
- **M:N 协程调度器、异步 Netpoller 与 OS 信号（`runtime/native/native_sched*.lin` + `native_netpoll*.lin` + `native_signal.lin`）**：采用 **`Coro`（协程执行载体）/ `Worker`（OS 线程，含主线程 `Worker 0` 隔离循环 `WorkerLoopMain` 防阻塞兄弟协程拖死主协程定时器唤醒，以及空闲备用池）/ `RunQ`（本地工作窃取队列）** 模型，Windows 下 `Coro` 栈默认 `256KB MEM_RESERVE` + 初始 `8KB` 可读写页与 `PAGE_GUARD` VEH 按需扩页，Linux / macOS / BSD 下采用 256KB 按需零页 `mmap` + 动态页大小 `mprotect(PROT_NONE)` 底部保护页，隔离每协程 `defer`/`recover`/用户态 `@ThreadLocal`；内置原子三态 `WaitSlot`、调度器集成 Timer 最小堆（精确休眠，`std.time.Sleep`/`SleepMillis`/`SleepNanos`）、零 `sysmon` 异步 Netpoller（Linux `epoll`、macOS/FreeBSD `kqueue` 256 事件批处理、通用 POSIX LT 安全 `poll(2)`（NetBSD 等默认后端）与 Windows TCP/UDP `IOCP` `GetQueuedCompletionStatusEx` 64 项批量取回 + `EnqueueCoroBatch` 批量唤醒，接入 `std.net` 读写与超时）、纯 Lin 异步安全 OS 信号支撑（`native_signal.lin`：Unix self-pipe + Linux x86_64 `rt_sigreturn` trampoline / Windows `SetConsoleCtrlHandler`）、阻塞调用 `RunQ` 移交（`Blocking`）及 `std.runtime`（`gc.lin` 与 `sched.lin` 拆分：`GcCollect`/`Yield`/`WaitSlot`/`Blocking`）。
- **`bare` 无运行时裸跑模式与正交能力位（`IS_BARE` / `HAS_FS` / `HAS_PROCESS` / `HAS_NET` / `HAS_THREADS`）**：目标平台按 `IS_BARE` 与 4 个编译期正交能力位分层——完整 OS（桌面/移动/服务端）为 `!IS_BARE` 且全 `true`，`wasm32-wasi` 为 `!IS_BARE` 与 `HAS_FS`/`HAS_PROCESS = true`（`NET`/`THREADS` 为 `false`），`wasm32-none`、`js-none` 与外部 PAL 目标 `x86_64`/`aarch64-custom`（单线程 GC + 非 `PT_TLS` + 10 符号 Tier 0 PAL `.a`）为 `!IS_BARE` 且其余 4 位为 `false`，`bare` 裸跑模式（`lin.toml` `bare = true` / `--bare`）及 MCU 裸机目标为 `IS_BARE = true`（4 位全 `false`）。`bare` 彻底跳过 GC、写屏障、Safepoint、Stack Map 与 M:N 调度器链接，语义期强制 `@NoGc` 并禁止 `import std.*` 及 `Print`/`Println`/`Assert`（`SEM065`）；`!HAS_THREADS` 目标在语义期禁止 `spawn`/`select`/`<-`，标准库按能力位标注 `@file:When(...)` 并在误用时输出带条件的 `SEM065` 诊断；`panic` 默认触发硬件 trap 或交由全局唯一的 `@PanicHandler` 接管。详细完成状态见下文第 5 节。
- **Fuzz 引擎 V2 与运行时 Sanitizer（`std/testing/fuzz.lin` + `runtime/native/native_{cov,memcheck,ubsan,gc_prof_race}.lin`）**：内置边覆盖位图、CMP-log（整型/串比较字典引导）与 Watchdog，配合 `--memcheck`/`--ubsan`/`--race` 检测桩（启用 sanitizer/coverage 时自动关闭冲突的 Load CSE、循环习语与循环展开）；全仓覆盖 14 个 `@Fuzz` 包（含 `compiler/ir/ir_opt_diff_fuzz_test.lin` 对 `--opt none/size/speed` 三档 IR 语义一致性差分 fuzz）。

## 编译器全管线能力与优化对齐矩阵

新增目标架构或持续演进编译器时，遵循“**前端重并行与缓存、通用优化优先上收至共享 IR 层（兼顾快编译预算，不做重型多趟分析）、架构相关优化按后端矩阵逐项对齐**”的原则。

- **4 档优化模式（`--opt=none|default|speed|size`，`compiler/ir/ir_types.lin` `IrOptMode`）**：
  - `none`：跳过 `OptimizeIrProgram` 绝大多数优化，**仅保留**语义必需的 `@TailRec` 强制尾递归消除、IR 降级期硬件原语替换、全程序可达性裁剪与后端常规代码生成；同时关闭全程序 `.lir` 模块 IR 缓存与内部 9–16B 双寄存器返回，用于最短编译或语义排障基线。
  - `default`（默认）：启用完整共享 IR 优化（单轮多块内联、去虚化/内联后轻量二次重优跳过冗余循环分析、支持 `--pgo` 热点内联/推测去虚化/块布局）与后端常规优化，平衡编译速度与运行性能。
  - `speed`：最高运行性能——多块内联扩至最多 6 轮与更高上限、去虚化后追加二次内联、二次重优与逃逸分析后重优均走全量管线，并开启 `speed` 专属优化：小计数循环 2×/4× 展开、x86_64 32B 热循环头对齐、ARM64/RV64/LoongArch64 16B 函数入口（及 ARM64 热循环头）对齐、x86_64（`v3` FMA3）/ARM64/RV64/LoongArch64 自动标量/SIMD FMA 融合（`mul+add/sub → VFMADD/VFMSUB/FMADD/FMSUB/FMLA`）。
  - `size`：最小产物体积——收紧多块内联（非 `@Inline` 仅单块极小函数、`loopBudget = 0`）、关闭推测去虚化与 PGO 热点扩增/布局、保留逃逸分析后轻量重优；x86_64 全程序路径跳过预编译 `runtime.lmod` 快路径以按需全量裁剪运行时。
- **图例**：`✅` 全量生效；`轻量`/`紧缩`/`激进`/`仅 @TailRec` 等标明该档行为差异；`部分` 已实现子集；`⬜` 规划中尚未实现；`—` 该档关闭或架构不适用。

### 1. 前端与工程管线优化

| 类别 | 优化 / 能力 | 状态 | `none` | `default` | `speed` | `size` | 位置 / 说明 |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| **增量构建与测试缓存** | `.lin/cache` 产物增量缓存 + `lin test` 包级并行与测试结果缓存（按 `opt` 档位独立建键） | ✅ | ✅ | ✅ | ✅ | ✅ | `compiler/cli/`、`compiler/driver/cache.lin` |
| **模块级 `.lmod` / `.lgraph` 缓存** | Stage 2B：基于 `apiHash` 的模块 DAG 持久化缓存（剥离导出 AST、IR 与 COMDAT 目标码，未改动的 `core/`/`std/` 与依赖包直接复用，覆盖 4 个 64 位原生架构与 WASM32/JS） | ✅ | ✅ | ✅ | ✅ | ✅ | `compiler/driver/lmod_driver.lin`、`compiler/syntax/ast_codec.lin`、`compiler/backend/*/lmod_*.lin` |
| **全程序 `.lir` 与运行时 IR 缓存** | Stage 2A：全程序管线模块级 `.lir` 预优化 IR 磁盘缓存（`none` 关闭）与 `runtime/` 预降级 IR 缓存（WASM Playground 内存缓存 + 磁盘缓存） | ✅ | 仅 runtime | ✅ | ✅（含展开预优） | ✅ | `compiler/ir/ir.lin`、`compiler/ir/ir_codec.lin`、`compiler/ir/ir_mod_cache.lin`、`compiler/backend/backend_host.lin` |
| **并行词法 / 解析** | 多文件按波次自适应多核并行 `ParseSource`，按导入发现序确定性合并 AST | ✅ | ✅ | ✅ | ✅ | ✅ | `compiler/driver/loader.lin` |
| **语义记忆化** | `ResolveTypeStr` 类型解析缓存与泛型单态化按实参去重 | ✅ | ✅ | ✅ | ✅ | ✅ | `compiler/sem/sem_resolve.lin` |
| **并行函数体检查** | 符号收集后按源码行跨度权重（`EstFuncBodyWeight`）LPT 调度只读共享 `TypeEnv` 分片并行检查 + 零拷贝只读解析缓存共享与确定性两波 `SemPendingInst` 重试，按源码序汇总诊断 | ✅ | ✅ | ✅ | ✅ | ✅ | `compiler/sem/sem_host_io.lin`、`sem_resolve.lin` |
| **字符串驻留** | 每文件/每线程无锁 `StringInterner`（40B 开放寻址 + `<=8B` `word0` 直比 + 关键字/常用词 `.rodata` 指针规范化 + `InternDot` 限定名缓存；WASM/JS 自动回退 `ByteAt`） | ✅ | ✅ | ✅ | ✅ | ✅ | `compiler/syntax/intern.lin`、`lexer.lin`、`parser.lin`、`ast_codec.lin` |

### 2. 共享 IR 层优化（全平台自动继承）

| 类别 | 优化 Pass | 状态 | `none` | `default` | `speed` | `size` | 位置 / 说明 |
| --- | --- | :---: | :---: | :---: | :---: | :---: | --- |
| **并行 IR 降级** | 波次分片自适应多核并行 IR 降级（含 `IrLocalUndo` O(1) 作用域撤销栈与闭包/`defer`/`spawn`/`recover`/`roBytes` 分片直降 + 布局/合成符号确定性重映射合并） | ✅ | ✅ | ✅ | ✅ | ✅ | `compiler/ir/ir.lin`、`ir_stmt.lin` |
| **内建硬件原语降级** | 降级后处理将 `core.math.Sqrt`/`SqrtF32` 与 `core.bits`（`LeadingZeros64`/`TrailingZeros64`/`CountOnes64`/`RotateLeft`·`Right`/`SwapBytes32`·`64`）转为专用 IR 节点，并按 `SimdOpDesc` 单一事实源保护 `core.simd` 20 类型向量内建调用 | ✅ | ✅ | ✅ | ✅ | ✅ | `compiler/ir/ir_mod_cache.lin`、`compiler/ir/simd_desc.lin`（`IrPostProcessSingleFunc`，降级后无条件执行） |
| **全程序可达性裁剪（用户 + 运行时 DCE）** | 降级期按入口根（`Main`/`@Export`/`@Test`/`@Bench`/`@PanicHandler`/`@Interrupt`）裁剪用户代码；合并期由共享 `ComputeIrReachable` / `PruneIrProgramByReachable` 统一裁剪未用用户及 `@Export` 运行时函数、全局与虚表（6 个 OS/Web 后端共享；裸机后端走 `ComputeBareReachableFuncs`） | ✅ | ✅ | ✅ | ✅ | ✅（x64 关 `runtime.lmod`） | `compiler/ir/ir.lin`、`compiler/ir/opt_pipeline.lin`、`compiler/backend/x64/x64_driver.lin` |
| **并行 IR 调度与分级重优** | 按函数权重降序 + 原子动态工作窃取并行优化；复用已预优化模块函数；去虚化/内联后二次重优在 `default`/`size` 走轻量管线（跳过冗余循环分析），`speed` 保持全量 | ✅ | — | 轻量重优 | 全量重优 | 轻量重优 | `compiler/ir/opt_pipeline.lin`（`OptimizeIrFuncsParallelEx`、`isPreOptimized`） |
| **自尾递归消除（TCO）** | 标量参数自尾递归自动转为入口循环（全平台 9 后端共享）；`none` 下仍强制消除 `@TailRec` 函数并校验（`VerifyTailRecEliminated`） | ✅ | 仅 `@TailRec` | ✅ | ✅ | ✅ | `compiler/ir/opt_tailrec.lin`（`EliminateSelfTailRecursion`） |
| **标量替换与槽提升（SROA / Mem2Reg）** | 未逃逸标量槽 Mem2Reg（`PromoteScalarSlots`）、全 20 类型 16B 与原生 32B（AVX2 / RVV `LMUL=2` / LASX）SIMD 及 `<=8B` 非 GC 聚合体槽提升（`PromoteSimdSlots`）、小结构体/`Option`/`Result` 临时槽转发及字段级拆解（`PromoteAggregateSlotsEx`，在 128-bit SIMD 后端同步拆解 256-bit `{ lo, hi }` 为双 16B 向量寄存器） | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_sroa.lin`、`compiler/ir/opt_simd.lin`、`compiler/ir/simd_desc.lin` |
| **常量折叠、无符号范围折叠与 CFG 化简** | 双侧有符号范围检查合并为单次无符号比较（`FoldUnsignedRangeChecks`）、复写传播（`IrCopyPropPass`）、常量/移位/Cast/Switch 折叠（`IrFoldConstantsAndSimplify`）与单前驱块合并/死块压缩（`CompactAndMergeCfgBlocks`） | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_const_dce.lin` |
| **循环优化（BCE / LICM / IVSR）** | 共享单次 CFG/支配树/自然循环分析：越界检查消除（无环函数亦清理常量/重复检查）、循环不变量外提与归纳变量强度削减 | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_loop.lin`（`RunLoopOptPassesEx`） |
| **循环习语识别（`memset`/`memcpy`）** | 64 位非裸机、非 sanitizer/覆盖率下，纯填充/清零/拷贝计数循环识别降级为 `memset`/`memcpy`（含运行期非重叠守卫） | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_loop_idiom.lin`（`RecognizeLoopIdiomsWithLoops`） |
| **小计数循环展开** | 小计数循环 2×/4× 展开（含多路并行累加器隐藏依赖延迟；sanitizer/覆盖率下关闭） | ✅ | — | — | ✅ | — | `compiler/ir/opt_loop_idiom.lin`（`UnrollSmallCountedLoops`，仅 `isSpeed`） |
| **`StringBuilder` 拼接消去** | 消除嵌套临时 `StringBuilder`（`ToString`/插值）及 `lin_str_concat`/`lin_str_concat_n` 中间堆分配，直写外层缓冲 | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_sb.lin`（`DeforestStringBuilderAppends`） |
| **局部值编号（LVN）与 Load CSE** | 块内公共子表达式消除、冗余 `Load` 消除与 Store-to-Load 转发（`--race`/`--cover` 下关闭 Load CSE） | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_const_dce.lin`（`EliminateLocalCommonSubexprsWithDefs`） |
| **DSE、写屏障 / 只写分配消除与死槽压缩** | 同块覆盖写 DSE、新分配未跨 Safepoint 对象安全 GC 写屏障消除、只写 GC 分配与局部槽消除、指令 DCE 及死栈槽压缩 | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_const_dce.lin`（`RunPostLoopCleanupPasses`、`EliminateWriteOnlyGcAllocs`、`EliminateWriteOnlyLocalSlots`、`CompactDeadSlots`） |
| **静态去虚化（`dyn Trait` 与闭包）** | 局部及单写槽已知 `dyn Trait`（`DevirtualizeLocalCalls`）与局部已知闭包（`DevirtualizeLocalClosures`）转直接调用，内联前后各执行一轮 | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_devirt.lin` |
| **Open-coded Defer** | 无 panic 路径彻底消除运行时调用并内联清理；可 panic 路径采用栈帧 `RtDeferFrame` 位图零站点调用（循环或 `>64` defer 回退动态栈） | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_defer.lin`（`OptimizeOpenCodedDefers`） |
| **函数内联（叶子 + 多块 + `@Inline`）** | 单块叶子内联（含 `<=8B` 聚合体与单条 `@Extern` 薄封装）与优先级多块内联（含循环内调用独立预算与 `@Inline` 强制预算）；`speed` 最多 6 轮、更高上限且去虚化后追加二次内联；`size` 仅非 `@Inline` 极小单块函数且 `loopBudget = 0` | ✅ | — | ✅（1 轮） | 激进（6 轮+二次） | 紧缩（单块/`@Inline`） | `compiler/ir/opt_inline.lin`（`InlineSmallLeafFuncs`、`InlineSmallMultiBlockFuncs`；`--hot-update` 热目标禁内联） |
| **逃逸分析与栈上分配（EA）** | Phase 1–3：过程间不逃逸摘要（含 `__lin_vt_*`/闭包/`dyn`/SB/List/`PinEnter`/`PinExit`），将未逃逸 `<=256B` `box T`、闭包环境、`MakeDynBox`、64 位 24B `StringBuilder` 头与 `ELEM_RAW` 48B `RtList` 头转栈槽分配 + 去写屏障；`size` 仅开 3A–3C 与 `cap==0`（关 `cap>0` 防 `lin_list_reserve` 膨胀） | ✅ | — | ✅ | ✅（全量重优） | 紧缩（3A–3C+`cap==0`） | `compiler/ir/opt_escape.lin`（`ComputeParamNoEscapeSummary`、`StackAllocateNonEscapingBoxes`、`StackAllocStringBuildersForFunc`） |
| **冷热块布局** | 将 `panic`/越界/不可达冷块沉至函数末尾，保持热路径顺序 fall-through | ✅ | — | ✅ | ✅ | ✅ | `compiler/ir/opt_const_dce.lin`（`LayoutHotColdBlocks`） |
| **Profile-Guided Opt（`--pgo`）** | 零依赖解析 gzip `pprof` protobuf 与 folded 栈文本（`lin profile --format pprof` → `lin build --pgo`），驱动热点内联权重、热点 `CallDyn` 推测去虚化（`SpeculativeDevirtualizeHotDynCalls`）与 PGO 冷热块布局（`LayoutHotColdBlocksWithPgo`） | ✅ | — | ✅（需 `--pgo`） | ✅（需 `--pgo`） | — | `compiler/ir/opt_pgo.lin`、`opt_devirt.lin`、`opt_inline.lin`、`opt_pipeline.lin` |

### 3. 后端优化对齐矩阵

| 优化项 | `none` | `default` | `speed` | `size` | x86_64 | ARM64 | RV64 | LoongArch64 | WASM32 | JS (ESM) | Cortex-M | RV32 bare |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **自适应多核并行代码生成**（`NatBackendWorkers` 蛇形均衡 + 确定性合并；WASM32/JS `!HAS_THREADS` 自动单线程回退） | ✅ | ✅ | ✅ | ✅ | ✅（上限 12） | ✅（上限 6） | ✅（上限 6） | ✅（上限 6） | ✅（上限 12） | ✅（上限 12） | — | — |
| **函数级 `.lobj` 机器码分片缓存**（`LINOBJ03` 128-bit 哈希 + `opt` 档位隔离命中跳过 regalloc 与发射） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — | — |
| **整数寄存器分配**（线性扫描 + 被调用者保存 + 后向边活跃扩展；x64/ARM64 含 `<=8B` 非 GC 聚合体直配） | ✅ | ✅ | ✅ | ✅ | ✅（含 `<=8B`） | ✅（`X19–X28` 含 `<=8B`） | ✅（`s2–s11`） | ✅（`s0–s8`） | —（栈机） | —（JS 局部） | ✅（`r8–r11`） | ✅（`s2–s11`） |
| **浮点寄存器分配**（独立浮点池线性扫描 + 跨调用保存恢复 + 直连硬件访存/运算） | ✅（RV64/LA64 关） | ✅ | ✅ | ✅ | ✅（XMM + `movapd`） | ✅（`D8–D15`） | ✅（`fs0–fs11` + 叶子 `ft`/`fa`） | ✅（`$fs0–$fs7` + 叶子 `$ft`/`$fa`） | — | — | —（FPU 可选） | — |
| **栈槽活跃区间着色复用**（互不重叠局部槽/溢出槽复用，GC 根按同 `layoutId` 复用；WASM32 含 `local` 与 shadow-frame 池化；MCU 含未用参数槽剔除） | ✅（MCU 关） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| **比较+分支融合与无分支条件选择**（`Cmp+Br` / `TEST` / `CBZ`·`CBNZ` / `BEQZ`·`BNEZ` 与 `CMOVcc` / `CSEL`·`FCSEL` / `MASKEQZ`·`NEZ`） | ✅（RV64/LA64/MCU 关） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅（`BccShort`） | ✅（`BEQZ`/`BNEZ`/`MASKEQZ`） | — | — | ✅（`CBZ`/`CBNZ`） | ✅（`Bcc` 融合） |
| **寻址与指令窥孔**（x64 SIB/`LEA` `*3`/`*5`/`*9`/单用地址融合/三指令 `match` 提取；ARM64 `LDUR/STUR`/`[Xn,Xm,LSL #k]`/`STP/LDP`/`TBZ/TBNZ/TST/CMN`/`MADD/MSUB`/bitmask/流式消除；RV64 Zba `SH1/2/3ADD` + `SD-LD`/`MV` 消除；LA64 `ALSL.D`/`LDX`·`STX` + `ST.D-LD.D`/`MV` 消除；WASM32 `local.tee`；MCU 16-bit 窄 Thumb/立即数折叠/外设基址复用与只读死段裁剪） | 仅基础（ARM64/RV64/LA64/MCU 关） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅（`local.tee`） | — | ✅（16-bit 窄码 + 外设基址） | ✅（立即数 + 外设基址） |
| **稠密 `Switch` 跳转表**（大 `match` 从 $O(N)$ 降为 $O(1)$；RV64/LA64/MCU ≥5 臂跳转表） | ✅（RV64/LA64/MCU 关） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅（`br_table`） | ✅（`switch`） | ✅（TBH / PIC JT32） | ✅（PC-rel int32 表） |
| **常量除模魔数乘法与小定长拷贝/清零展开**（非 2 次幂魔数乘法 + 内联 `CopyMem`/`ZeroMem` 展开） | ✅（MCU 关） | ✅ | ✅ | ✅ | ✅（SSE2 `<=256B`） | ✅（NEON `<=128B`） | ✅（魔数 + `<=64B`） | ✅（魔数 + `<=64B`） | ✅（`memory.copy`/`fill`） | — | ✅（UMULL/SMULL + size≤16B / ≤32B） | ✅（MULH/MULHU + 16/32/64B） |
| **内部 9–16B 聚合体双寄存器返回**（绕过 hidden `sret`，`ComputeRegPairRetFuncs`） | — | ✅ | ✅ | ✅ | ✅（`RAX+RDX`） | ✅（`X0+X1`） | ✅（`a0+a1`） | ✅（`$a0+$a1`） | — | — | — | — |
| **叶子函数精简序言与寄存器扩展**（x64 零影区 + 叶子 XMM 池；ARM64 轻量栈帧；RV64/LA64 零帧 `omitFrame` + 叶子调用者保存池；MCU `leafZeroMode`/0 栈帧 + ISR 瘦身） | ✅（RV64/LA64/MCU 关） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅（`omitFrame`） | ✅（`omitFrame`） | — | — | ✅（`leafZeroMode`） | ✅（0 栈帧 + ISR 瘦身） |
| **热循环头与函数入口对齐**（x64 循环头 32B `NOP` 对齐；ARM64/RV64/LA64 函数入口及 ARM64 热循环头 16B 对齐） | — | — | ✅ | — | ✅（循环 32B） | ✅（函数/循环 16B） | ✅（函数 16B） | ✅（函数 16B） | — | — | — | — |
| **自动标量 / SIMD FMA 融合**（相邻 `mul+add/sub` 自动融合为 `VFMADD`/`VFMSUB`/`FMADD`/`FMSUB`/`FMLA`/`VFMADD`，显式 `core.simd.*.Fma` 全档生效） | — | — | ✅ | — | ✅（`v3` FMA3） | ✅（`FMADD`/`FMSUB`/`FMLA`） | ✅（`FMADD`/`FMSUB`/RVV `m1`·`m2`） | ✅（`FMADD`/`FMSUB`/LSX·LASX） | — | — | — | — |
| **硬件浮点 `Sqrt` 发射** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅（`Math.sqrt`） | ✅（!softFloat VSQRT） | ✅（!softFloat FSQRT） |
| **硬件位运算与旋转习语融合**（`LeadingZeros`/`TrailingZeros`/`CountOnes`/`RotateLeft`·`Right`/`SwapBytes32`·`64` + 常量移位旋转习语） | ✅（RV64/LA64/MCU 关） | ✅ | ✅ | ✅ | ✅（`ROR`/`ROL` + `BSWAP`） | ✅（`EXTR`/`RORV` + `REV`） | ✅（Zbb + 旋转） | ✅（`CLZ`/`CTZ`/`REVB`/`ROTR` + SWAR） | ✅（无 `bswap`） | — | ✅（`CLZ`/`RBIT`/`REV`） | ✅（Zbb 门控 + 紧凑旋转） |
| **便携 SIMD 硬件向量内建**（`core.simd` 全 20 类型 128/256-bit，由 `SimdOpDesc` 单一事实源驱动，其余平台/位宽软件回退） | ✅ | ✅ | ✅ | ✅ | ✅（全 **20 类型**：128b SSE2/SSE4.1 + `v3` 256b AVX2/`VFMADD`） | ✅（全 **10 类 128b** NEON + 256b 双 128b SROA 拆槽） | ✅（全 **20 类型**：`--cpu rva23` 128b `LMUL=1` + 256b `LMUL=2`，默认 RV64GC 0 条 RVV） | ✅（全 **20 类型**：默认 128b LSX + 双 128b SROA 拆槽，`--cpu la464` 原生 256b LASX） | ✅（全 **10 类 128b** SIMD128 `v128` + 256b 双 128b SROA 拆槽） | — | — | — |
| **硬件密码加速**（AES-NI / ARMv8 AES 4 块 CTR、`PCLMULQDQ` / `PMULL` GHASH 与 AVX2 / NEON ChaCha20，`std.crypto`） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | — | — | — | — |

- **`core.simd` 完整 20 类型矩阵与 5 后端硬件降级边界（全 4 档 `--opt` 验证）**：
  - **公有 20 类型矩阵**（按 6 个元素家族文件拆分：`core/simd/simd_{f32,f64,i8,i16,i32,i64}.lin`）：覆盖 `F32`/`F64`/`I8`/`U8`/`I16`/`U16`/`I32`/`U32`/`I64`/`U64` × 128-bit（10 类型：`F32x4`/`F64x2`/`I8x16`/`U8x16`/`I16x8`/`U16x8`/`I32x4`/`U32x4`/`I64x2`/`U64x2`）与 256-bit（10 类型：`F32x8`/`F64x4`/`I8x32`/`U8x32`/`I16x16`/`U16x16`/`I32x8`/`U32x8`/`I64x4`/`U64x4`）。
  - **`SimdOpDesc` 单一事实源**（`compiler/ir/simd_desc.lin`）：`IrParseSimdTypeName` / `IrParseSimdSym` / `IrBackendSupportsSimd` / `IrMatchBackendSimdOp` 统一驱动 IR 内联保护（`ir_mod_cache.lin`）、SIMD 槽提升（`opt_simd.lin`）与全部 5 个 SIMD 后端的指令分发，保证前端保护与后端降级零漂移。
  - **5 后端覆盖与 256-bit 硬件降级策略**：
    - **`x86_64`**：全部 **20 类型**（128-bit 基线 SSE2 / `--cpu x86-64-v2` SSE4.1 单指令最值，`--cpu x86-64-v3` 解锁原生 256-bit AVX2 + FMA3；`baseline`/`v2` 上的 256-bit 类型与 `FromHalves`/256-bit `New` 自动走双 128-bit 硬件向量拆分 + SROA 拆槽，`I64x2`/`U64x2` `Min`/`Max` 保留安全标量回退）；
    - **`RV64` RVV 1.0**（`--cpu rva23`，默认 RV64GC 保持 0 条 RVV 指令）：全部 **20 类型**（128-bit `LMUL=1` + 256-bit `LMUL=2` 偶对齐寄存器对真宽指令，`I8x32`/`U8x32` `vl=32` 走 `vsetvli`）；无 RVV 目标走安全标量回退；
    - **`LoongArch64` LSX / LASX**：全部 **20 类型**（默认启用全 10 类 128-bit LSX，256-bit 自动走双 128-bit LSX 硬件向量拆分 + SROA 拆槽；`--cpu la464` 解锁全 10 类原生 256-bit LASX 真宽指令，严守 `$xr0..$xr23` 调用者保存 ABI）；
    - **`--cpu native` 本机自动映射**：编译期按 `core.cpu.FeatureMask()` 仅在全部必需特征位均置位时晋级到当前宿主架构的最高规范档位，具体位掩码直入代码生成与编译缓存键，且跨架构交叉编译显式报错拒绝；
    - **`ARM64` NEON**（`compiler/backend/arm64/arm64_simd.lin`）：全部 **10 个 128-bit 类型**（含 7 条纯 NEON `I64x2`/`U64x2` `Mul`，零标量回退）；全部 10 个 256-bit 类型走 **双 128-bit 硬件向量拆分（2× NEON + SROA 拆槽）**；
    - **`WASM32` SIMD128**：全部 **10 个 128-bit 类型**（原生 `0xFD` `v128` 指令降级）；全部 10 个 256-bit 类型走 **双 128-bit 硬件向量拆分（2× `v128` + SROA 拆槽）**；仅无 128-bit SIMD 硬件的目标（RV32 / Cortex-M / JS / RV64GC）走安全标量回退。

### 4. 后端平台与运行时支撑矩阵

以下能力属于目标 ISA、运行时与工具链基础支撑，不随 `--opt` 档位开关变化：

| 维度 | 能力项 | x86_64 | ARM64 | RV64 | LoongArch64 | WASM32 | JS (ESM) | Cortex-M | RV32 bare |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **分支安全** | 超长条件分支松弛（防短跳位移溢出） | ✅ | ✅ | ✅ | ✅（`B` ±128MB） | —（结构化） | —（结构化） | ✅（`Bcc.W`） | ✅（`JAL`） |
| **底层原语** | 原子操作与内存屏障（`AtomicOp`/`Fence`，x64 SeqCst `xchg` + TSO 无栅栏读） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **底层原语** | 内联汇编（`asm {}`） | ✅ | ✅ | ✅ | ✅ | — | — | ✅ | ✅ |
| **浮点回退** | 无 FPU 软浮点切换（`--soft-float`） | ✅（bare，0 XMM/AVX） | — | ✅（bare） | — | — | — | ✅ | ✅ |
| **运行时集成** | 并发 GC（bump 快路径 / 无锁标记位 / 线程局部 `wbBuf` / StackMap V2 压缩去重 / Span Scavenge / `LIN_MEMLIMIT`）/ M:N 调度器（`Worker 0` 隔离 + Netpoll 256 批处理唤醒）/ `@ThreadLocal` | ✅ | ✅ | ✅ | ✅ | 单线程增量 Mark-Sweep GC + Span 合并 + 空闲链表 | 单线程增量 Mark-Sweep GC + Span 合并 + 空闲链表 | — | — |
| **运行时集成** | 阻塞外部调用 GC 包装（`opt_blocking.lin` `enter/exit_blocking` 防 STW 饥饿/死锁） | ✅ | ✅ | ✅ | ✅ | — | — | — | — |
| **零开销路径** | `@NoGc` 免 GC Safepoint / 精确栈图跳过 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **系统与裸机** | Linux 零 libc 纯 syscall（`--no-libc`） | ✅ | ✅ | ✅ | ✅ | — | — | — | — |
| **系统与裸机** | `@Interrupt` 中断向量 / `@PanicHandler` 异常接管 | ✅（bare 含 `@Interrupt`/`iretq` + 0 Red Zone/隐式 XMM） | ✅（bare 含 `@Interrupt`/`eret`） | ✅（bare 含 `@Interrupt`/`mret`） | ✅（bare 含 `@Interrupt`/`ertn`） | Panic | Panic | ✅ | ✅ |
| **ABI 与产物** | 输出形态 | exe/dll/so/dylib/lib/a/efi/elf | exe/dll/so/dylib/lib/a/efi/elf | elf/so/a/efi/bin/hex | elf/so/a/efi | `.wasm` | `.mjs` | `.elf`/`.bin`/`.hex` | `.elf`/`.bin`/`.hex` |
| **FFI 与动态链接** | `CFunc` 回调 + 外部动态库导入 / `RPATH` | ✅（Win64 与 SysV AMD64 `<=16B` 按 8B 拆传 + `CFunc.Of` 回调跳板全 4 档对称） | ✅（AAPCS64/DarwinPCS 按值结构体/HFA + `CFunc.Of` 回调跳板） | ✅ | ✅ | 宿主导入 | `globalThis`/ESM | `CFunc` | `CFunc` |
| **确定性输出** | 零时间戳/零随机 UUID/有序布局（自举 `stage1 == stage2` 不动点基线） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **调试与回溯** | DWARF 行号表 / Panic 源行栈回溯 / Source Map | ✅ | ✅ | ✅（含 bare `.debug_line`） | ✅ | 部分（`LIN_WASM_NAMES=1` `name` 段） | ✅（Source Map v3 `.mjs.map`） | ✅（`.debug_line`） | ✅（`.debug_line`） |

### 5. 目标能力分层与完成状态矩阵

与第 3–4 节后端矩阵同口径维护，图例：`✅` 已实现且能力位为 `true`、`部分` 仅提供受限子集、`⬜` 规划中（尚未实现前能力位保持 `false`）、`—` 目标不适用或有意不提供。

> **门禁与软实现铁律**：`Has*()` 仅在对应实现真正落地后才置 `true`；**只对语义等价的纯计算或单线程锁做软实现**（如 `soft-float`、单线程 `Once`/`Lazy`/`Mutex`），**不为缺失的 OS 能力提供虚假运行时桩**（如内存假文件系统或把 `spawn` 退化为同步执行），缺失能力一律由编译期 `SEM065` 拦截。

| 能力 / 模块 | 对应 `BuildTarget` | 完整 OS（Win/Linux/macOS/FreeBSD/NetBSD/Android/OHOS/iOS） | `wasm32-wasi`（WASI p1） | `js-none` / `wasm32-none` / `*-custom`（外部 PAL） | 裸机与 UEFI（`*-none` / Cortex-M / `*-uefi`） |
| --- | --- | :---: | :---: | :---: | :---: |
| **零依赖核心库**（`core.*`：alloc/arch/atomic/audit/bits/buf/cpu/embed/ffi/fmt/hint/math/mem/mmio/prelude/simd/sort/sync） | 无需门禁 | ✅ | ✅ | ✅ | ✅ |
| **最小宿主约定**（`Println` / `std.time` / 非加密 `std.rand` `Rng`） | 无需门禁 | ✅ | ✅ | ✅（`std.time` 宿主时钟） | —（`Rng.FromSeed` 可用于 `--bare`） |
| **托管堆与 GC**（`^T` / `String` / 容器 / `box` / `fixed`） | `!IS_BARE` | ✅ | ✅ | ✅ | — |
| **纯 GC 通用库**（`alloc`/`bytes`/`crypto`/`encoding`/`ffi`/`hash`/`io`/`json`/`serde`/`path`/`strings`/`testing`/`prelude`） | `!IS_BARE` | ✅ | ✅ | ✅ | — |
| **本地文件系统**（`std.fs` / `std.gen` / `hot_io`） | `HAS_FS` | ✅ | ✅（WASI p1 `fs_wasi.lin`） | — | — |
| **进程、环境与 OS 信号**（`std.os` `ShutdownSignal`/`WatchSignals`/`NotifySignals` + `std.process`） | `HAS_PROCESS` | ✅ | 部分（`os_wasi.lin`，信号返回 `.Unsupported`，无 `std.process`） | — | — |
| **原生 Socket、TLS 1.3 与 HTTP/HTTPS**（`std.net` `WriteVectored`/`SendFile`/`SpliceTo`/UDP `SendBatch`·`RecvBatch`/GSO·GRO/`AsRawFd`·`AsRawSocket` + 泛型 `std.tls.Stream[S]` + `std.http` 默认无限 Keep-Alive / 16KiB Pipelining 批量刷新 / `>64KiB` 缓冲收缩） | `HAS_NET` | ✅ | —（WASI p1 无） | — | — |
| **OS 线程与 M:N 调度器**（`spawn`/`select`/`Channel`） | `HAS_THREADS` | ✅ | — | — | — |
| **GC 控制与堆剖析**（`std.runtime` `gc.lin`：`GcCollect`/`ReadGcStats`/`HeapProfile`） | `!IS_BARE` | ✅ | ✅ | ✅ | — |
| **调度器与任务观测**（`std.runtime` `sched.lin`：`DumpTasks`/`Yield`/`WaitSlot`/`Blocking`） | `HAS_THREADS` | ✅ | — | — | — |
| **单线程同步软实现**（`Once`/`Lazy`/`WaitGroup`/`RwLock`） | — | ✅（并发） | ✅（`sync_single.lin`） | ✅（`sync_single.lin`） | —（用 `core.sync`） |
| **热更新**（`runtime/hot/` RCU 快照 VM + `std.hot` 门面与文件监听） | `!IS_BARE` / `HAS_FS` / `HAS_THREADS` | ✅ | 部分（文件+内存加载，无 watch） | 部分（内存加载） | — |
| **无 FPU 软浮点**（`--soft-float`） | — | — | — | — | ✅ |
| **门禁统一迁移**（`compiler/` 与 `std/` 现有 `@file:When`） | 5 能力位 | ✅ | ✅ | ✅ | — |

## 内部与运行时符号命名规范

Lin 的源码内建、运行时导出与编译器合成符号按架构层次严格划分为 **4 个命名空间**，避免符号冲突并明确编译期/链接期/运行期边界。

### 1. 四大符号命名空间总览

| 前缀 | 命名风格 | 所在层 | 是否进入符号表 | 职责边界与代表示例 |
| --- | --- | --- | :---: | --- |
| **`__Lin*`** | 双下划线 + `PascalCase` | `core/`、`std/prelude/` 源码 | 否（编译期消解） | 源码级编译器内建（`@Intrinsic`）：在 IR lowering 阶段直接替换为机器指令或 IR 节点，永不落盘。例：`__LinAesEncRaw`、`__LinAvx2FmaPdRaw`、`__LinPopcnt64Raw`、`__LinCpuIdRaw`、`__LinListSeq`、`__LinHashTag` |
| **`lin_<subsys>_*`** | 单前缀 + `snake_case` | `runtime/` `@Export` / `core`/`std` `@Extern` | 是（C ABI 函数） | 普通运行时函数库，按子系统分前缀，供编译器 `CallDirect` 与标准库 `@Extern` 调用。例：`lin_gc_alloc`、`lin_sched_yield`、`lin_list_push`、`lin_os_env`、`lin_cov_reset` |
| **`__lin_*`** | 双下划线 + `snake_case` | 编译器/链接器/汇编/`compiler-rt` 级 | 是（保留符号） | 编译器合成符号、链接器段与启动钩子、软浮点/宽整数/协程汇编桩、编译器直接访存的全局标志及用户可覆写弱钩子（类比 C/LLVM 的 `__cxa_*`、`__aeabi_*`）。例：`__lin_str_*`、`__lin_vtbl_*`、`__lin_td_*`、`__lin_sf_f64_add`、`__lin_gc_safepoint_flag`、`__lin_global_alloc` |
| **无前缀标准 C ABI** | 标准 C 命名 | `runtime/native/native_linux_sys.lin`、`runtime/wasm/wasm_shim.lin` | 是（零 libc / WASM 兼容） | 仅在无 libc（纯 syscall Linux）或 WASM 环境下故意提供的标准 C / POSIX 符号（如 `memcpy`、`memset`、`malloc`、`free`、`abort`、`mmap`、`pthread_*`），**禁止**用于 Lin 私有辅助函数 |

### 2. `lin_<subsys>_*` 运行时子系统清单

| 类别 | 前缀 | 职责说明 |
| --- | --- | --- |
| **容器与字符串** | `lin_str_*`、`lin_sb_*`、`lin_list_*`、`lin_map_*`、`lin_slice_*`、`lin_eq_*`、`lin_hash_*` | 字符串、`StringBuilder`、动态数组、哈希表、切片操作与通用比较/哈希运行时辅助 |
| **内存与安全检测** | `lin_gc_*`、`lin_raw_*`、`lin_memcheck_*`、`lin_ubsan_*`、`lin_race_*` | 并发 GC 分配/根追踪/回收、底层无托管原始分配、`--memcheck` / `--ubsan` / `--race` 检测桩 |
| **并发与网络** | `lin_sched_*`、`lin_task_*`、`lin_chan_*`、`lin_mutex_*`、`lin_wait_*`、`lin_netpoll_*` | M:N 协程调度器、任务生成/join、通道、互斥锁、原子三态 `WaitSlot` 与跨平台异步 Netpoller |
| **OS 与平台支撑** | `lin_os_*`、`lin_fs_*`、`lin_plat_*`、`lin_unix_abi_*`、`lin_nat_*`（仅限后端汇编桩）、`lin_sys_*`、`lin_wasm_*` | 进程/环境/退出（含 `lin_os_init_args`、`lin_os_set_args`、`lin_os_set_envp`、`lin_os_environ`）、基础文件 IO、平台抽象 HAL（Win/Unix/WASM）、Unix 内部常量/ABI 桥（`runtime/native/native_unix_abi.lin`，区别于外部 `*-custom` C ABI PAL `lin_pal_*`）、原生后端发射的汇编/元数据桩桥接（`x64`/`arm64`/`rv64`/`la64` → `runtime/native/*.lin` `@Extern`）、底层系统调用封装与 WASM 格式化/打印辅助（`lin_wasm_fmt_*`、`lin_wasm_print_*`） |
| **工具链与运行态** | `lin_test_*`、`lin_bench_*`、`lin_fuzz_*`、`lin_cov_*`、`lin_hot_*`、`lin_prof_*`、`lin_assert_*`、`lin_panic_*`、`lin_defer_*`、`lin_recover_*`、`lin_print_*` | `@Test` / `@Bench` / `@Fuzz` / 覆盖率 / 热更新 VM / 剖析 / 断言 / panic / defer / recover 与标准打印 |

### 3. `__lin_*` 编译器/链接器保留前缀清单

1. **编译器合成元信息与辅助函数**：
   - 字符串与只读数据：`__lin_str_*`、`__lin_bstr_*`、`__lin_ro_sl_*`、`__lin_ubsan_loc_*`
   - 虚表与类型描述符：`__lin_vt_*`（方法包装）、`__lin_vtbl_*`（虚表数据）、`__lin_td_*`（类型描述符）、`__lin_td_name_*`（类型名）、`__lin_td_offs_*`（字段偏移）
   - 泛型/派生与控制流合成：`__lin_closure_*`、`__lin_fnwrap_*`、`__lin_cfunc_tramp_*`（x86_64 SysV / ARM64 C 回调跳板）、`__lin_defer_fn_*`、`__lin_defer_panic_*`、`__lin_recover_fn_*`、`__lin_spawn_fn_*`、`__lin_clone_*`、`__lin_drop_*`、`__lin_eq_*`、`__lin_eqval_*`、`__lin_cmpval_*`、`__lin_hash_*`、`__lin_hashval_*`、`__lin_dbg_*`、`__lin_tostr_*`、`__lin_serde`
   - 全局/TLS/初始化与栈图：`__lin_global_*`（模块全局槽）、`__lin_mod_init_*`、`__lin_mod_reg_gc_*`、`__lin_mod_tls_init_*`、`__lin_tls_*`、`__lin_stack_funcs`、`__lin_stack_sites`、`__lin_debug_funcs`、`__lin_cov_counters`、`__lin_cov_meta_str`
   - 热更新元数据：`__lin_hot_abi_hash_str`、`__lin_hot_aot_addrs`、`__lin_hot_baseline_desc`、`__lin_hot_global_addrs`、`__lin_hot_patch_table`
2. **链接器段边界与启动入口钩子**：`__lin_text_base`、`__lin_text_end`、`__lin_rdata_base`、`__lin_data_lma`、`__lin_data_len`、`__lin_bss_start`、`__lin_crt_main`、`__lin_test_main`、`__lin_bench_main`、`__lin_fuzz_main`、`__lin_so_init`、`__lin_so_fini`、`__lin_so_inited`、`__lin_rt_init_globals`、`__lin_user_init_globals`、`__lin_user_register_gc_roots`、`__lin_user_tls_init`、`__lin_user_panic_hook`
3. **软浮点 / 宽整数 / 协程 / 汇编 / WASM `compiler-rt` 垫片**：`__lin_sf_f32_*`、`__lin_sf_f64_*`、`__lin_i128_*`、`__lin_u128_*`、`__lin_f16_to_f32`、`__lin_f32_to_f16`、`__lin_f64_to_f16`、`__lin_f64_to_i128`、`__lin_f64_to_u128`、`__lin_rv32_*`、`__lin_cm_*`、`__lin_wasm_*`（`alloc`/`memcpy`/`memset`/`write_stdout`/`proc_exit`/`clock_nanos`/`trap`/`stack_ptr`/`stack_top`/`set_gc_wb`）、`__lin_coro_start`、`__lin_coro_switch`、`__lin_coro_trampoline`、`__lin_setjmp`、`__lin_longjmp`、`__lin_nat_panic_div0`、`__lin_nat_panic_mod0`、`__lin_div_zero_panic`、`__lin_rem_zero_panic`
4. **编译器直接访存的运行时全局变量**：`__lin_gc_safepoint_flag`、`__lin_gc_wb_enabled`、`__lin_gc_enter_blocking_capture`、`__lin_linux_envp`、`__lin_sys_envp`、`__lin_main_tls_buf`、`__lin_sys_main_tls_page`
5. **用户可覆写全局弱钩子**：`__lin_global_alloc`、`__lin_global_alloc_zeroed`、`__lin_global_realloc`、`__lin_global_free`（默认由 `runtime/` 实现，用户通过 `@GlobalAllocator` 替换）

### 4. 新增符号决策策略与注意事项

1. **按层级三选一，禁止混用**：
   - 在 IR 降级时直接消除、不落符号表的语言/硬件原语 → `__Lin<Action>[Raw]`（`PascalCase`）。
   - 由 `runtime/` 导出、走标准 C ABI 调用的普通运行时函数 → `lin_<subsys>_<action>`（`snake_case`），优先复用既有子系统前缀。
   - 编译器/链接器合成的数据与辅助函数、汇编/软浮点/宽整数垫片、编译器直接读写的全局状态标志或用户可覆写弱钩子 → `__lin_<subsys>_<name>`（`snake_case`）。
2. **禁止新增无前缀的私有导出**：除零 libc / WASM 必需的标准 C / POSIX 兼容符号外，`runtime/` 中的所有 `@Export` 均须带 `lin_` 或 `__lin_` 前缀（如 WASM 内部辅助应使用 `lin_wasm_*` 而非裸 `wasm_*`）。仅在 `runtime/` 包内部互调的函数直接使用普通 Lin 函数调用，**不加 `@Export("lin_*")`**；`@Export("lin_*")` 仅用于跨边界入口（编译器直接发射调用、`core`/`std` `@Extern` 调用、或跨平台链接期多态实现）。
3. **修改存量符号须评估 `stage0` 与零 libc 链接器影响**：`compiler/backend/*/lmod_*.lin`（特别是 Linux 零 libc 符号识别与死代码裁剪）、`runtime/hot/` 及各平台启动桩直接按前缀/精确符号名匹配；批量重命名存量 `lin_*` / `__lin_*` 前须同步更新四套链接器并评估是否需要 bump `stage0`。自 `stage0-20261227-4657607` 起，原 `lin_rt_*`、`lin_nat_*` 运行时导出及旧过渡转发桩已全部清理完毕；`lin_nat_*` 现专指后端发射的汇编/元数据桩。
