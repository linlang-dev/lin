# Lin 编译器架构

Lin 编译器现已**完全自举**并彻底移除 C17 后端，全平台统一采用零外部工具链（零 gcc / 外部 linker / `codesign`）的 **29 目标**原生后端：**Windows x86_64 / ARM64 Native PE64**、**Linux / FreeBSD / Android / OHOS x86_64 / ARM64 / RISC-V 64 / LoongArch64 Native ELF64**（`x86_64-linux` / `aarch64-linux` / `riscv64-linux` / `loongarch64-linux` 默认零 libc 纯 syscall 静态 ELF64，并支持 `no_libc = true` / `--no-libc` 门禁）、**macOS / iOS / iOS Simulator ARM64 Native Mach-O 64**、**WASM32 Native**、**JavaScript（ES Module `.mjs`）**、**4 架构 64 位 UEFI（`x86_64`/`aarch64`/`riscv64`/`loongarch64-uefi` PE32+ `.efi`）**、**64 位裸机内核 ELF64（`x86_64`/`aarch64`/`riscv64`/`loongarch64-none`）**、**RISC-V 32（RV32IM）** 与 **ARM Cortex-M（`thumbv7em-none` Thumb-2）** 裸机 ELF32 / raw `.bin`，全平台支持可执行文件、`--shared` / `shared = true` 动态库（`.dll`/`.so`/`.dylib`）与 `--static` / `static = true` 静态库（`.a`/`.lib`）直出。冷启动自举采用上一版官方 Release 原生二进制（经 SHA-256 校验，支持 `LIN_STAGE0` 离线覆盖）。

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
| `compiler/` | 单包（`compiler/lin.toml`）分层自举编译器：`main.lin`（入口）、`wasm_playground.lin`（WASM32 浏览器入口）及 12 个单向依赖子模块：`diag/`（零依赖结构化 `Diagnostic`、`DiagCode`、紧凑 `Span` 与 JSON/文本格式化）、`target/`、`manifest/`（清单、SemVer、索引与 Git 锁定，宿主端负责发布）、`dwarf/`、`syntax/`、`sem/`、`ir/`、`driver/`（`.lmod`/`.lgraph` 模块级增量 DAG 驱动、加载与审计）、`cli/`（子命令、测试/基准/Fuzz 调度器与 `--pgo` 入口）、`hot/`（`.lbc` 字节码、基线快照、离线测试 VM 与 ABI 校验）、`backend/`、`tools/`（`fmt`、`fix`、`lint`、`doc`、`gen`、`lsp`、`inspect`、`llms`、`mcp`、`semver_check`、`spec`），另设 `e2e/` 端到端回归测试 |
| `core/` | 纯 Lin 无 GC / 零 OS 基础库（`core/lin.toml`，`bare = true`：`core.prelude`、`core.ffi`、`core.alloc`、`core.sort`、`core.math`、`core.mem`、`core.bits`、`core.simd`、`core.fmt`、`core.buf`、`core.embed`、`core.arch`、`core.cpu`、`core.atomic`、`core.audit`、`core.mmio`、`core.sync`、`core.hint`） |
| `runtime/` | 纯 Lin 核心运行时（`runtime/*.lin` + `runtime/native/*.lin` + `runtime/wasm/*.lin`，以及仅在 `--hot-update` 时并入用户 IR 的 `runtime/hot/*.lin` RCU 字节码 VM） |
| `std/` | 纯 Lin 标准库模块（`std/lin.toml`：`std.prelude`、`std.io`、`std.bytes`、`std.strings`、`std.path`、`std.fs`、`std.os`、`std.process`、`std.crypto`、`std.tls`、`std.net`、`std.http`、`std.json`、`std.serde`、`std.encoding`、`std.hash`、`std.rand`、`std.sync`、`std.time`、`std.runtime`、`std.ffi`、`std.alloc`、`std.hot`、`std.gen`、`std.testing`） |
| `tests/` | 端到端核心语言回归测试套件（由 `lin test tests` 驱动） |

## 并发三色 GC、M:N 调度器与 `bare` 无运行时架构

- **并发三色标记-清除 GC（`runtime/native/native_gc*.lin`）**：基于 `.rdata` 精确栈图（**StackMap V2** `"LSM2"` 紧凑编码：8B 槽位位图 / 稀疏 delta-varint / 未对齐字节偏移三模式 + 跨函数去重，`compiler/backend/natcore/natcore_shared.lin`）与循环 Safepoint 精准追踪托管引用根；采用 Size-Class 8KB Span 分页（Unix `mmap` 按 8KB 对齐）+ 3 级 48-bit `PageMap` 位图回收，支持**空闲 Span 物理页回收（Scavenge）与 `LIN_MEMLIMIT` 软内存上限**，配合混合写屏障、阻塞系统调用停顿与后台并发标记线程（Windows Event / POSIX `pthread_cond`）；`fixed` 保持为词法 Keep-Alive 根保活作用域（不做分代写屏障与并发搬迁压缩）。
- **M:N 协程调度器、异步 Netpoller 与 OS 信号（`runtime/native/native_sched*.lin` + `native_netpoll*.lin` + `native_signal.lin`）**：采用 **`Coro`（协程执行载体）/ `Worker`（OS 线程，含主线程 `Worker 0` 隔离循环 `WorkerLoopMain` 防阻塞兄弟协程拖死主协程定时器唤醒，以及空闲备用池）/ `RunQ`（本地工作窃取队列）** 模型，Windows 下 `Coro` 栈默认 `256KB MEM_RESERVE` + 初始 `8KB` 可读写页与 `PAGE_GUARD` VEH 按需扩页，Linux / macOS 下采用 256KB 按需零页 `mmap` + `mprotect(PROT_NONE)` 底部保护页，隔离每协程 `defer`/`recover`/用户态 `@ThreadLocal`；内置原子三态 `WaitSlot`、调度器集成 Timer 最小堆（精确休眠，`std.time.Sleep`/`SleepMillis`/`SleepNanos`）、零 `sysmon` 异步 Netpoller（Linux `epoll` 与 macOS `kqueue` 256 事件批处理、Windows TCP/UDP `IOCP` `GetQueuedCompletionStatusEx` 64 项批量取回 + `EnqueueCoroBatch` 批量唤醒，接入 `std.net` 读写与超时）、纯 Lin 异步安全 OS 信号支撑（`native_signal.lin`：Unix self-pipe + Linux x86_64 `rt_sigreturn` trampoline / Windows `SetConsoleCtrlHandler`）、阻塞调用 `RunQ` 移交（`Blocking`）及 `std.runtime`（`gc.lin` 与 `sched.lin` 拆分：`GcCollect`/`Yield`/`WaitSlot`/`Blocking`）。
- **`bare` 无运行时裸跑模式与 5 个正交能力位（`HAS_GC` / `HAS_FS` / `HAS_PROCESS` / `HAS_NET` / `HAS_THREADS`）**：目标平台按 5 个编译期正交能力位分层——完整 OS（桌面/移动/服务端）为全 `true`，`wasm32-wasi` 为 `HAS_GC`/`HAS_FS`/`HAS_PROCESS = true`（`NET`/`THREADS` 为 `false`），`wasm32-none` 与 `js-none` 仅 `HAS_GC = true`，`bare` 裸跑模式（`lin.toml` `bare = true` / `--bare`）及 MCU 裸机目标为全 `false`。`bare` 彻底跳过 GC、写屏障、Safepoint、Stack Map 与 M:N 调度器链接，语义期强制 `@NoGC` 与禁用 `Print`/`Println`/`Assert`（`SEM065`）；`!HAS_THREADS` 目标在语义期禁止 `spawn`/`select`/`<-`，标准库按能力位标注 `@file:When(...)` 并在误用时输出带条件的 `SEM065` 诊断；`panic` 默认触发硬件 trap 或交由全局唯一的 `@PanicHandler` 接管。详细完成状态见下文第 4 节。

## 编译器全管线能力与优化对齐矩阵

新增目标架构或持续演进编译器时，遵循“**前端重并行与缓存、通用优化优先上收至共享 IR 层（兼顾快编译预算，不做重型多趟分析）、架构相关能力与优化按后端矩阵逐项对齐**”的原则：

### 1. 前端与工程管线

| 类别 | 优化 / 能力 | 状态 | 位置 / 说明 |
| --- | --- | :---: | --- |
| **增量构建与测试** | `.lin/cache` 产物增量缓存 + `lin test` 包级并行与测试结果缓存 | ✅ | `compiler/cli/`、`compiler/driver/` |
| **优化档位框架** | `--opt=default\|speed\|size\|none` 全链路接入（CLI、缓存 key、IR 与后端按档位分流） | ✅ | `compiler/cli/`、`compiler/ir/ir_types.lin` |
| **语义记忆化** | `ResolveTypeStr` 类型解析缓存与泛型单态化按实参去重 | ✅ | `compiler/sem/sem_resolve.lin` |
| **并行词法/解析** | 多文件按波次自适应多核并行 `ParseSource`，按导入发现序确定性合并 AST | ✅ | `compiler/driver/loader.lin` |
| **字符串驻留** | 标识符与类型名 Interning，减少词法/AST/语义期重复哈希与拷贝 | ⬜ | 降低自举与大工程内存分配 |
| **并行函数体检查** | 符号收集后各函数体只读共享 `TypeEnv` 分片并行检查，按源码序汇总诊断 | ✅ | `compiler/sem/sem_host_io.lin` |
| **模块摘要与 `.lmod` 增量缓存** | 基于 `apiHash` 的 `.lmod` / `.lgraph` DAG 模块级持久化缓存（缓存剥离导出 AST、IR 与 COMDAT 目标码，未修改的 `std/`/`core/` 与依赖包直接复用） | ✅ | `compiler/driver/lmod_driver.lin`、`compiler/syntax/ast_codec.lin`、`compiler/ir/ir_mod_cache.lin` |
| **Fuzz 引擎 V2 与 Sanitizer** | 边覆盖位图 + CMP-log（整型/串比较字典引导）+ Watchdog + `--memcheck`/`--ubsan`/`--race`，全仓 14 包 `@Fuzz`（含 `--opt none/size/speed` 三档 IR 优化器差分 fuzz） | ✅ | `std/testing/fuzz.lin`、`runtime/native/native_{cov,memcheck,ubsan,gc_prof_race}.lin`、`compiler/ir/{ir_sanitize,ir_opt_diff_fuzz_test}.lin` |

### 2. 共享 IR 层（全平台自动继承）

| 类别 | 优化 / 能力 | 状态 | 位置 / 说明 |
| --- | --- | :---: | --- |
| **并行降级** | 波次分片自适应多核并行 IR 降级（确定性合并） | ✅ | `compiler/ir/ir.lin` |
| **并行优化与 `irOpt` 提速** | 按权重降序蛇形均衡并行 IR 优化（含 `I32`/`Switch`/`Cast` 常量折叠、复写传播、块/指令 DCE、`<=8B` 聚合体与单条 `@Extern` 薄封装叶子内联、`@Inline` 独立预算深层穿透内联、`--opt default/size` 轻量二次重优跳过冗余循环分析、模块预优化复用） | ✅ | `compiler/ir/opt_pipeline.lin`、`opt_const_dce.lin`、`opt_inline.lin` |
| **用户代码 DCE** | 以 `Main`/`@Export`/`@Test`/`@Bench`/`@PanicHandler`/`@Interrupt` 为根的用户代码可达性裁剪 | ✅ | `compiler/ir/ir.lin` |
| **内联改写** | `core.math.Sqrt`/`SqrtF32` → `UnaryOp("sqrt")` 硬件浮点开方 IR 节点 | ✅ | `compiler/ir/ir_mod_cache.lin` |
| **运行时 IR 复用** | `runtime/` IR 预降级缓存（WASM Playground 内存缓存 + OS 后端全局 `lin-build/runtime/` 与 `lin-build/mod/` 二进制磁盘缓存） | ✅ | `compiler/ir/ir_codec.lin`、`compiler/ir/ir_mod_cache.lin`、`compiler/backend/backend_host.lin` |
| **运行时合并 DCE** | 用户 + `runtime/` 合并后在共享 IR 层统一按调用图裁剪未用 `@Export` 运行时函数（各后端链接期已分别裁剪，见第 3 节） | ⬜ | 待上收至 `compiler/ir/` |
| **标量替换（SROA）** | 未逃逸小值结构体、`Option`/`Result` 跨块临时槽转发、含 `<=8B` 聚合体字段的字段级标量拆解，以及 `<=8B` 非 GC 聚合体与 16B/32B SIMD 槽位提升 | ✅ | `compiler/ir/opt_sroa.lin`、`opt_simd.lin` |
| **去虚化（Devirt）** | 局部及单写槽已知 `dyn Trait` 去虚化、局部闭包去虚化（`DevirtualizeLocalClosures`）与热点推测去虚化（`SpeculativeDevirtualizeHotDynCalls`） | ✅ | `compiler/ir/opt_devirt.lin` |
| **冷热块布局** | 将 `panic`/越界/不可达冷块沉至函数末尾，保持热路径顺序 fall-through | ✅ | `compiler/ir/opt_const_dce.lin`、`opt_pipeline.lin` |
| **局部值编号（LVN）** | 基本块内公共子表达式消除，合并重复常量、字段偏移、纯算术/比较计算，以及同块冗余 `Load` 消除与 Store-to-Load 转发 | ✅ | `compiler/ir/opt_const_dce.lin`（`EliminateLocalCommonSubexprs`） |
| **循环优化（LICM / IVSR）** | 自然循环不变量外提（纯计算、`FieldAddr`、只读未逃逸参数槽跨写外提与只读 `lin_list_len`/`lin_str_len`）与归纳变量强度削减（`iv * inv` / 大步长 `IndexAddr` 转前缀初始化+递推加法） | ✅ | `compiler/ir/opt_loop.lin`（`HoistLoopInvariants`、`ReduceLoopInductionVariables`） |
| **循环习语与小循环展开** | 纯填充/清零/拷贝循环识别降级为 `memset`/`memcpy`（含运行期非重叠守卫）；`--opt speed` 下小计数循环 2×/4× 展开（含多路并行累加器） | ✅ | `compiler/ir/opt_loop_idiom.lin`（`UnrollSmallCountedLoops`） |
| **边界检查消除（BCE）** | 常量下标、同块去重与规范 `+1` 归纳变量循环（含元素写入与外层非负传递如 `j = i + 1`）越界检查消除 | ✅ | `compiler/ir/opt_loop.lin`（`EliminateRedundantBoundsChecks`） |
| **Profile-Guided Opt（`--pgo`）** | 纯 Lin 零依赖解析 gzip `pprof` protobuf 与 folded 栈文本（`lin profile --format pprof` → `lin build --pgo`），驱动热点内联与布局权重 | ✅ | `compiler/ir/opt_pgo.lin`、`compiler/cli/cli_build.lin` |
| **Open-coded Defer** | 无 panic 路径消除全部运行时调用并内联清理；可 panic 路径采用栈帧 `RtDeferFrame` 位图零站点调用（循环与 >64 defer 回退动态栈） | ✅ | `compiler/ir/opt_defer.lin` |
| **`StringBuilder` 拼接消去** | 消除嵌套临时 `StringBuilder` 与 `lin_str_concat`/`lin_str_concat_n` 中间堆分配，直写外层缓冲 | ✅ | `compiler/ir/opt_sb.lin` |
| **自尾递归优化（TCO）** | 标量参数自尾递归自动转为入口循环（全平台 9 后端共享，消除递归栈帧与调用开销） | ✅ | `compiler/ir/opt_tailrec.lin`（`EliminateSelfTailRecursion`） |
| **逃逸分析（EA）** | Phase 1+2：函数内及跨 `CallDirect` 参数不逃逸摘要的未逃逸小 `box T`（`<= 256B`）转栈槽分配 + 去写屏障 + SROA 联动（容器/闭包/字段级深度逃逸待扩展） | 部分 | `compiler/ir/opt_escape.lin`（`ComputeParamNoEscapeSummary`、`StackAllocateNonEscapingBoxes`） |
| **死存储/写屏障/只写分配消除** | 同块覆盖写 DSE、新分配未跨 Safepoint 对象的安全 GC 写屏障消除，以及只写 GC 分配与局部槽消除 | ✅ | `compiler/ir/opt_const_dce.lin`（`EliminateDeadStoresAndWriteBarriers`、`EliminateWriteOnlyGcAllocs`、`EliminateWriteOnlyLocalSlots`） |
| **位运算内联改写** | `core.bits`（`LeadingZeros64`/`TrailingZeros64`/`CountOnes64`/`RotateLeft32`·`64`/`RotateRight32`·`64`/`SwapBytes32`·`64`）降级为专用 IR 节点 | ✅ | `compiler/ir/ir_mod_cache.lin`（配合 x64 `ROR`/`ROL`、ARM64 `EXTR`/`RORV`、WASM32 硬件发射及后端常量移位旋转习语融合） |

### 3. 后端对齐检查表

| 维度 | 能力 / 优化项 | x86_64 | ARM64 | RV64 OS | LoongArch64 | WASM32 | JS (ESM) | Cortex-M | RV32 bare | RV64 bare |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **编译并行度** | 自适应多核蛇形均衡并行代码生成 + 确定性合并（`NatBackendWorkers`） | ✅ | ✅ | ✅ | ✅ | ⬜ | ⬜ | — | — | — |
| **体积裁剪** | 运行时/链接级可达性 DCE（裁剪未用运行时与辅助例程） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **整数寄存器分配** | 线性扫描 + 被调用者保存寄存器 + 非 RPO 后向边活跃扩展 + `<=8B` 非 GC 小结构体 GPR 直配 | ✅（含 `<=8B` 聚合体 GPR 直配） | ✅（含 `<=8B` 聚合体 `X19–X28` 直配） | ✅ | ✅ | —（栈机） | —（JS 局部） | ✅ | ✅ | ✅ |
| **浮点寄存器分配** | 独立浮点寄存器池线性扫描 + 直连硬件浮点访存/运算（消除 GPR↔FP 跨域搬运） | ✅（XMM + `movapd`） | ✅（`D8–D15` 直连） | ⬜ | ⬜ | —（栈机） | —（JS 局部） | ⬜ | — | ⬜ |
| **指令选择/窥孔** | 比较+分支融合（`Cmp+Br` / `TEST` 零比较 / `CBZ`·`CBNZ` 零分支）与简单菱形/单臂无分支条件选择（`CMOVcc` / `CSEL`·`FCSEL`） | ✅ | ✅ | ⬜ | ⬜ | — | — | ⬜ | ⬜ | ⬜ |
| **寻址与窥孔** | SIB 变址寻址融合（含栈数组直连与 `LEA` `*3`/`*5`/`*9` 乘加削减）、非内联 `match` 临时槽三指令字段提取融合与冗余 `mov` 消除 | ✅ | 部分（`ADD LSL` + 回落消跳） | ⬜ | ⬜ | ⬜ | — | ⬜ | ⬜ | ⬜ |
| **栈机窥孔与槽复用** | $O(N)$ 单遍 `local.set`+`local.get` 折叠（`local.tee`）与 `local` 槽位复用 | — | — | — | — | ✅ | — | — | — | — |
| **控制流派发** | 稠密 `Switch` 跳转表（大 `match` 从 $O(N)$ 降为 $O(1)$） | ✅ | ✅ | ⬜ | ⬜ | `br_table` ✅ | `switch` ✅ | ⬜ | ⬜ | ⬜ |
| **算术与内存** | 非 2 次幂常量除模魔数乘法 + SSE2/SIMD 小定长拷贝/清零展开 | ✅ | ✅ | ⬜ | ⬜ | ⬜ | — | ⬜ | ⬜ | ⬜ |
| **内部调用 ABI** | 内部未取址 9–16B 聚合体双寄存器返回（绕过 hidden sret） | ✅（`RAX+RDX`） | ✅（`X0+X1`） | ⬜ | ⬜ | — | — | ⬜ | ⬜ | ⬜ |
| **调用优化** | 叶子函数零影区精简序言 / 共享 IR 自尾递归消除（TCO） | ✅ | ✅ | 部分（IR TCO） | 部分（IR TCO） | 部分（IR TCO） | 部分（IR TCO） | 部分（IR TCO） | 部分（IR TCO） | 部分（IR TCO） |
| **分支安全** | 超长条件分支松弛（防短跳位移溢出） | ✅ | ✅ | ✅ | ✅（`B` ±128MB） | —（结构化） | —（结构化） | ✅（`Bcc.W`） | ✅（`JAL`） | ✅（`JAL`） |
| **硬件指令** | 浮点 `Sqrt` 硬件指令降级 | ✅ | ✅ | ✅ | ✅ | ✅ | `Math.sqrt` ✅ | ⬜ | ⬜ | ⬜ |
| **硬件位运算** | `LeadingZeros`/`TrailingZeros`/`CountOnes`/`RotateLeft`·`Right`/`SwapBytes32`·`64` 单指令发射与常量移位旋转习语融合 | ✅（`ROR`/`ROL` + `BSWAP`） | ✅（`EXTR`/`RORV` + `REV`） | ⬜ | ⬜ | ✅（无 `bswap`） | ⬜ | ⬜ | ⬜ | ⬜ |
| **便携 SIMD** | `core.simd` 128-bit（`F32x4`/`F64x2`/`I32x4`/`U32x4`/`U8x16`）与 256-bit（`F32x8`/`F64x4`/`I32x8`/`U32x8`/`U8x32`）硬件向量内建（含 `Shl`/`Shr`/`Rotl`/`Rotr` 与 `Fma`，未接入平台自动回退） | ✅（SSE2 XMM + `x86-64-v3` AVX2 YMM / `VFMADD` 直配） | ✅（NEON + `FMLA`/`FMADD` + `Q16–Q31`/`Q3–Q7` 直配与安全点按需保存） | ⬜ | ⬜ | ✅（SIMD128 + `v128` 直配） | ⬜ | ⬜ | ⬜ | ⬜ |
| **硬件密码加速** | AES-NI / ARMv8 AES（4 块并行 CTR）、`PCLMULQDQ` / `PMULL` GHASH 与 AVX2/SIMD ChaCha20（`std.crypto`，其余平台软件回退） | ✅（AES-NI + `PCLMULQDQ` + AVX2 ChaCha20） | ✅（ARMv8 AES + `PMULL` + NEON `U32x4` ChaCha20） | —（软件回退） | —（软件回退） | —（软件回退） | —（软件回退） | — | — | — |
| **底层原语** | 原子操作与内存屏障（`AtomicOp`/`Fence`，x64 SeqCst `xchg` + TSO 无栅栏读） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **底层原语** | 内联汇编（`asm {}`） | ✅ | ✅ | ✅ | ✅ | — | — | ✅ | ✅ | ✅ |
| **浮点回退** | 无 FPU 软浮点切换（`SoftFloat`） | — | — | — | — | — | — | ✅ | ✅ | ✅ |
| **运行时集成** | 并发 GC（bump 快路径 / 无锁标记位 / 线程局部 `wbBuf` / StackMap V2 压缩去重 / Span Scavenge / `LIN_MEMLIMIT`）/ M:N 调度器（`Worker 0` 隔离 + Netpoll 256 批处理唤醒）/ `@ThreadLocal` | ✅ | ✅ | ✅ | ✅ | 单线程增量 Mark-Sweep GC + Span 合并 + 空闲链表 | 单线程增量 Mark-Sweep GC + Span 合并 + 空闲链表 | — | — | — |
| **运行时集成** | 阻塞外部调用 GC 包装（`enter/exit_blocking` 防 STW 饥饿/死锁） | ✅ | ✅ | ✅ | ✅ | — | — | — | — | — |
| **零开销路径** | `@NoGC` 免 GC Safepoint / 精确栈图跳过 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **系统与裸机** | Linux 零 libc 纯 syscall（`--no-libc`） | ✅ | ✅ | ✅ | ✅ | — | — | — | — | — |
| **系统与裸机** | `@Interrupt` 中断向量 / `@PanicHandler` 异常接管 | Panic | Panic | Panic | Panic | Panic | Panic | ✅ | ✅ | ✅ |
| **ABI 与产物** | 输出形态 | exe/dll/so/dylib/lib/a/efi/elf | exe/dll/so/dylib/lib/a/efi/elf | elf/so/a/efi | elf/so/a/efi | `.wasm` | `.mjs` | `.elf`/`.bin`/`.hex` | `.elf`/`.bin`/`.hex` | `.elf`/`.bin`/`.hex`/`.a` |
| **FFI 与动态链接** | `CFunc` 回调 + 外部动态库导入 / `RPATH` | ✅（Win64 对称；SysV 待拆传增强） | ✅（AAPCS64/DarwinPCS 按值结构体/HFA + `CFunc.Of` 回调跳板） | ✅ | ✅ | 宿主导入 | `globalThis`/ESM | `CFunc` | `CFunc` | `CFunc` |
| **确定性输出** | 零时间戳/零随机 UUID/有序布局（自举 `stage1 == stage2` 不动点基线） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **调试与回溯** | DWARF 行号表 / Panic 源行栈回溯 | ✅ | ✅ | ✅ | ✅ | ⬜ | ⬜ | ✅（`.debug_line`） | ✅（`.debug_line`） | ✅（`.debug_line`） |

### 4. 目标能力分层与完成状态矩阵

与第 3 节后端优化矩阵同口径维护，图例：`✅` 已实现且能力位为 `true`、`部分` 仅提供受限子集、`⬜` 规划中（尚未实现前能力位保持 `false`）、`—` 目标不适用或有意不提供。

> **门禁与软实现铁律**：`Has*()` 仅在对应实现真正落地后才置 `true`；**只对语义等价的纯计算或单线程锁做软实现**（如 `soft-float`、单线程 `Once`/`Lazy`/`Mutex`），**不为缺失的 OS 能力提供虚假运行时桩**（如内存假文件系统或把 `spawn` 退化为同步执行），缺失能力一律由编译期 `SEM065` 拦截。

| 能力 / 模块 | 对应 `BuildTarget` | 完整 OS（Win/Linux/macOS/BSD/Android/OHOS/iOS） | `wasm32-wasi`（WASI p1） | `js-none` / `wasm32-none` | 裸机与 UEFI（`*-none` / Cortex-M / `*-uefi`） |
| --- | --- | :---: | :---: | :---: | :---: |
| **零依赖核心库**（`core.*`：alloc/arch/atomic/audit/bits/buf/cpu/embed/ffi/fmt/hint/math/mem/mmio/prelude/simd/sort/sync） | 无需门禁 | ✅ | ✅ | ✅ | ✅ |
| **最小宿主约定**（`Println` / `std.time` / 非加密 `std.rand` `Rng`） | 无需门禁 | ✅ | ✅ | ✅（`std.time` 宿主时钟） | —（`Rng.FromSeed` 可用于 `--bare`） |
| **托管堆与 GC**（`^T` / `String` / 容器 / `box` / `fixed`） | `HAS_GC` | ✅ | ✅ | ✅ | — |
| **纯 GC 通用库**（`alloc`/`bytes`/`crypto`/`encoding`/`ffi`/`hash`/`io`/`json`/`serde`/`path`/`strings`/`testing`/`prelude`） | `HAS_GC` | ✅ | ✅ | ✅ | — |
| **本地文件系统**（`std.fs` / `std.gen` / `hot_io`） | `HAS_FS` | ✅ | ✅（WASI p1 `fs_wasi.lin`） | — | — |
| **进程、环境与 OS 信号**（`std.os` `ShutdownSignal`/`WatchSignals`/`NotifySignals` + `std.process`） | `HAS_PROCESS` | ✅ | 部分（`os_wasi.lin`，信号返回 `.Unsupported`，无 `std.process`） | — | — |
| **原生 Socket、TLS 1.3 与 HTTP/HTTPS**（`std.net` `WriteVectored`/`SendFile`/`SpliceTo`/UDP `SendBatch`·`RecvBatch`/GSO·GRO/`AsRawFd`·`AsRawSocket` + 泛型 `std.tls.Stream[S]` + `std.http` 默认无限 Keep-Alive / 16KiB Pipelining 批量刷新 / `>64KiB` 缓冲收缩） | `HAS_NET` | ✅ | —（WASI p1 无） | — | — |
| **OS 线程与 M:N 调度器**（`spawn`/`select`/`Channel`） | `HAS_THREADS` | ✅ | — | — | — |
| **GC 控制与堆剖析**（`std.runtime` `gc.lin`：`GcCollect`/`ReadGcStats`/`HeapProfile`） | `HAS_GC` | ✅ | ✅ | ✅ | — |
| **调度器与任务观测**（`std.runtime` `sched.lin`：`DumpTasks`/`Yield`/`WaitSlot`/`Blocking`） | `HAS_THREADS` | ✅ | — | — | — |
| **单线程同步软实现**（`Once`/`Lazy`/`WaitGroup`/`RwLock`） | — | ✅（并发） | ✅（`sync_single.lin`） | ✅（`sync_single.lin`） | —（用 `core.sync`） |
| **热更新**（`runtime/hot/` RCU 快照 VM + `std.hot` 门面与文件监听） | `HAS_GC` / `HAS_FS` / `HAS_THREADS` | ✅ | 部分（文件+内存加载，无 watch） | 部分（内存加载） | — |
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
| **OS 与平台支撑** | `lin_os_*`、`lin_fs_*`、`lin_plat_*`、`lin_nat_*`（仅限后端汇编桩）、`lin_sys_*`、`lin_wasm_*` | 进程/环境/退出（含 `lin_os_init_args`、`lin_os_set_args`、`lin_os_set_envp`、`lin_os_environ`）、基础文件 IO、平台抽象 HAL（Win/Unix/WASM）、原生后端发射的汇编/元数据桩桥接（`x64`/`arm64`/`rv64`/`la64` → `runtime/native/*.lin` `@Extern`）、底层系统调用封装与 WASM 格式化/打印辅助（`lin_wasm_fmt_*`、`lin_wasm_print_*`） |
| **工具链与运行态** | `lin_test_*`、`lin_bench_*`、`lin_fuzz_*`、`lin_cov_*`、`lin_hot_*`、`lin_prof_*`、`lin_assert_*`、`lin_panic_*`、`lin_defer_*`、`lin_recover_*`、`lin_print_*` | `@Test` / `@Bench` / `@Fuzz` / 覆盖率 / 热更新 VM / 剖析 / 断言 / panic / defer / recover 与标准打印 |

### 3. `__lin_*` 编译器/链接器保留前缀清单

1. **编译器合成元信息与辅助函数**：
   - 字符串与只读数据：`__lin_str_*`、`__lin_bstr_*`、`__lin_ro_sl_*`、`__lin_ubsan_loc_*`
   - 虚表与类型描述符：`__lin_vt_*`（方法包装）、`__lin_vtbl_*`（虚表数据）、`__lin_td_*`（类型描述符）、`__lin_td_name_*`（类型名）、`__lin_td_offs_*`（字段偏移）
   - 泛型/派生与控制流合成：`__lin_closure_*`、`__lin_fnwrap_*`、`__lin_cfunc_tramp_*`（ARM64 C 回调跳板）、`__lin_defer_fn_*`、`__lin_defer_panic_*`、`__lin_recover_fn_*`、`__lin_spawn_fn_*`、`__lin_clone_*`、`__lin_drop_*`、`__lin_eq_*`、`__lin_eqval_*`、`__lin_cmpval_*`、`__lin_hash_*`、`__lin_hashval_*`、`__lin_dbg_*`、`__lin_tostr_*`、`__lin_serde`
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
