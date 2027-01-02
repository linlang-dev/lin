# Lin 迭代路线图

本文件是 Lin 的唯一进度清单。**只维护阶段勾选与当前焦点，不写按提交堆积的过程日记。**

当前阶段：**M1–M13 已完成，当前焦点：M14（`0.23.0` 周期，进行中）**

---

## M14：全架构 SIMD 满血、全功能外部 PAL 与 `--cpu` 硬件演进（`0.23.0` 周期，进行中）

目标：在 M1–M13 全架构自举与优化矩阵清零基础上，推进 42 符号零双标极简外部 PAL 全功能闭环、细粒度 `--cpu` 硬件档位演进，以及编译器/运行时 SIMD Dogfooding 与跨语言基准持续优化。

- [x] **完整 20 类型便携 SIMD 矩阵与 5 后端硬件降级**：`SimdOpDesc` 单一事实源；x86_64 全 20 类（SSE2/SSE4.1/AVX2）、ARM64 NEON 全 10 类 128-bit、WASM32 SIMD128 全 10 类 128-bit、RV64 RVV 1.0 `LMUL=1/2` 全 20 类（`--cpu rva23`）、LoongArch64 LSX/LASX 全 20 类（`--cpu la464`）；全 5 端 16B SIMD SROA 零溢出拆槽（128-bit 后端 256-bit 双 128-bit 硬件向量拆分）
- [x] **后端优化矩阵 100% 清零（0 个 `⬜`）与底层架构去重**：Cortex-M & RV32 bare 稠密跳转表、魔数除模 + 分档拷贝/清零展开、硬件 `Sqrt`（`--soft-float` 0 FPU）；4 端 `.lobj` 缓存 / `lmod_obj` / ELF64 链接器统一收口；`native_unix_abi.lin` 划界重命名；`benchmarks/` 8 项计算/GC/I/O 跨语言基准套
- [x] **`*-custom` 外部 C ABI PAL 全功能闭环（42 符号零双标极简契约）**：
  - [x] Tier 0 精简对齐（`12 → 10` 符号：`lin_pal_write` + `lin_pal_clock_ns`，8 必选 + 2 可选）与 Tier 1 `PROCESS`（7 符号，`-P pal_process=true`）
  - [x] Tier 1 `NET`（10 符号，`-P pal_net=true`，支持单线程独立运行与开线程协同运行）
  - [x] Tier 1 `THREADS`（7 符号，`-P pal_threads=true`，Futex 极简核驱动 M:N 调度器与并发 GC）
- [x] **`BuildTarget.IS_BARE`、`TargetOS.None` 与旧兼容层收口**：全仓完成 `@NoGc`、`BuildTarget.IS_BARE`、`TargetOS.None`、`alias` 与 `core.alloc` 切换，新增 `bare` 模式编译期拦截 `import std.*`（`SEM065`），并于新 `stage0` 发布后彻底移除旧兼容别名（`TargetOS.Freestanding`、`BuildTarget.HAS_GC`、`@NoGC`、旧 `type` 别名、`I64ToString`、`std.alloc` 与 `WARN007`–`WARN009`）
- [ ] **`--cpu` 硬件档位与扩展指令演进**：
  - [x] **`--cpu native`**：编译期自动探测本机硬件特征映射（**跨架构交叉编译显式报错拒绝**，专用于本机编译本机运行，不用于跨机分发）
  - [ ] **`--cpu x86-64-v4`**：AVX-512VL 实用加速路线（EVEX 编码、`ymm16–31` 32 寄存器、原生 64-bit `vpmullq`/`vpminsq`/`vprolq`/`vpternlogd` 加速现有 128/256-bit 与密码学/扫描热点，不盲目膨胀公有 512-bit 类型）
  - [ ] **`--cpu armv8.4-a`**：解锁 `DotProd`（`SDOT`/`UDOT`）、`SHA3`（`EOR3`/`RAX1`）与 `FP16`
  - [ ] **MCU 细粒度核档位**：按需扩展 `cortex-m0+` / `cortex-m33` / `rv32imac`
  - [ ] **（低优先级）细粒度 `--cpu` 特征增减语法**：按需支持类似 `--cpu baseline,+aes,-sse2` 的正交特征开关语法，统一管理各架构 ISA 扩展（如裸机开关 SSE/FPU 或按需启用加密扩展），避免堆叠碎片化 `--no-xxx` 标志。
- [x] **编译器/运行时 SIMD Dogfooding 与持续性能对比优化**：
  - [x] **前端与核心标准库 SIMD 接入**：`compiler/syntax/lexer_simd.lin`、`std/bytes`、`std/strings`、`std/encoding`、`std/json` 与 `std/crypto`（SHA-NI / AVX2 ChaCha20-Poly1305）接入 `core.simd` 与硬件指令
  - [x] **首阶段 `Map` 与 `String` 普惠优化**：8-way SWAR 控制字节分组探测、8 槽小表初始化、短键叶函数哈希/相等、`Map[String, I64]` 与 `m.Get(k) ?? d` 寄存器直调，以及 `String + I64/U64.ToString()` 栈缓冲零临时分配融合
  - [x] **运行时 `Map`/`String` 与服务库 SIMD 深化**：`Map` 升级 16-way SSE2 SIMD 分组探测、交错布局（32B `Map[String, I64]`/`Map[String, String]` 与 16B `Map[I64, I64]`）、运行时 CPUID 门控 AES-NI 长串哈希、短键纯叶快路径及 `Map[I64, I64]`/`Map[String, String]` 特化；`runtime/strings.lin` 向量化 `LinStrContains`/`RtStrEq`、`std/http` 头部扫描（4K 严格行扫描 `870 ns → 265 ns`）与 `std/json` AVX2 `U8x32` + 单遍 `CopyUnescapedPrefixSimd`
  - [x] **编译器中端分配压降与 22 项跨语言基准持续打磨**：按 worker 隔离的 `IrOptScratch` 缓冲复用压降 `irOpt` 分配 ~60%（`+1322MB → +531MB`，`sroa`/`dce`/`loop` 显著提速，冷编 `~7.3s → ~6.5s`）；刷新 `lin-benchmarks` 22 项（15 项常规 + 7 项 `@NoGc`）Lin / Cangjie / Go / Rust / C# NativeAOT 对比基准（`map_str` `65ms → 57ms` 居首，`json` `37ms → 36ms`）
- [x] **模式匹配布尔表达式 `expr is Pattern`（语言表达力演进）**：将 `is` 与 `as` 升格为硬关键字（共 32 个硬关键字），支持一等布尔模式匹配表达式（`PREC_EQ` 优先级、可反驳要求 `SEM010`、Rule 1 `{` 消歧）与流敏感真值绑定作用域（`&&` 右侧、`if` 的 `then` 块、条件型 `for` 循环体、`match` 守卫及分支体），并将旧 `if let`/`for let` 弃用为 `WARN007`（支持 `lin fix` 安全自动迁移）。
- [x] **旁路契约 `.lins` L1/L2 增强与可选 L3/L4 形式化验证演进**：保持零侵入 `.lin` 核心语言与 `--bare` 零开销前提，已分阶段落地 L1/L2 增强（有界量词 `forall`/`exists`/`implies`、旁路 `helper fun`、`policy` 全局帧条件 `read`/`write`、`examples` `=> is Pattern [where Expr]`、`machine` 有界 BFS 穷举与死锁检测）、可选 **L3**（默认仅跑 L1+L2，显式 `verify { mode: auto|prove; unwind }` 启用纯值子集 `Typed IR -> SMT` 有界模型检验，内置纯 Lin CDCL/位爆破求解器 + 可选 `--solver z3|cvc5`，`SPEC009`）与按需 **L4**（`lin spec export --backend lean4 [--out <dir>]` 旁路导出，生成 `.lean` + `lakefile.lean` + `lean-toolchain`，`SPEC010`）。

---

## 已完成里程碑（M1–M13）

### M13：新 OS 移植便利性与 PAL 抽象层

目标：将散落在 `runtime/`、`std/`、`core/cpu/` 与 `compiler/backend/` 的 247 处 `BuildTarget.OS` 平台分支收口为清晰的双层 PAL（Platform Abstraction Layer）与表驱动配置，使新 POSIX OS 的接入成本降至「1 份常量/布局表 + 1 条目标描述」，并让非 POSIX 自研 OS 通过静态库与 10 个 C ABI 钩子免改编译器跑通完整 GC 与纯 GC 标准库（严守零虚假运行时桩铁律）。

#### Phase 1：双层 PAL 契约、表驱动收口与防腐门禁

- [x] **双层 PAL 契约与表驱动 OS 常量/元数据收口**：
  - 定义 **Tier 0 最小自举契约（10 个 C ABI 原语：8 必选 + 2 可选）**：`lin_pal_alloc_pages`、`lin_pal_free_pages`、`lin_pal_write`、`lin_pal_exit`、`lin_pal_abort`、`lin_pal_clock_ns`、`lin_pal_random_bytes`、`lin_pal_stack_bounds`（单线程 GC 可免注册），以及可选 `lin_pal_yield` / `lin_pal_sleep_ns`；同步定义 **Tier 1 并发/网络/FS 契约**（线程/互斥/条件变量、Netpoller、文件与进程）。
  - 将 `runtime/platform_unix.lin`、`runtime/native/`、`std/{fs,net,os,process,ffi}/` 中的 OS 常量与结构体偏移（`errno`、`O_*`、`MAP_*`、`SOL_SOCKET`/`SO_*`、`stat`/`sockaddr`/`sigaction`/`dirent`）收口为单文件表驱动 `runtime/pal/pal_<os>.lin`；同步将 `compiler/backend/` 中的 ELF `PT_INTERP`/`DT_NEEDED`/`libc` 入口元数据收口至 `compiler/target/`，并将 `core/cpu/cpu.lin` 对未知/自定义 OS 收敛为安全 baseline ISA 默认值（绝不发非法 syscall）。
  - 保持 `std` 能力裁剪 100% 绑定 `BuildTarget.HAS_*` 能力位而非 `OS` 枚举，确保新目标按能力位自动复用全部 `core.*` 与纯 GC `std`（`alloc`/`bytes`/`strings`/`json`/`serde`/`crypto`/`encoding`/`hash`/`io`/`path`/`testing`）。
- [x] **移植指南与分层冒烟测试 + CI 防腐门禁**：
  - 新增 `docs/porting-new-os.md`（含 Tier 0/Tier 1 契约表、新增 OS 清单、表驱动常量模板与自研 OS 链接示例）；
  - 建立 Tier 0 / Tier 1 分层移植冒烟测试集，并将交叉编译产物检查与导出/未定义符号白名单校验纳入 `just check` / Tier 4，防止 PAL 契约随日常提交腐烂。

#### Phase 2：`posix-generic` 通用适配层与 BSD 双标杆验证

- [x] **抽取 `posix-generic` 通用 POSIX 适配层**：
  - 共享 `mmap`/`munmap`/`madvise`、`pthread` 线程与同步原语、`clock_gettime`、`open`/`read`/`write` 等通用 POSIX 路径，各 Unix OS 仅保留薄常量/偏移表与链接器元数据；
  - 新增基于 POSIX `poll(2)` 的通用 Netpoller 后端（明确处理水平触发 LT 与现有 ET `WaitSlot` 语义差异：唤醒后立即摘除兴趣位防 100% CPU 忙等），作为新 POSIX 目标低门槛默认后端，`kqueue`/`epoll` 作为 Tier 1 高性能特化。
- [x] **FreeBSD 闭环 + 全新 BSD（NetBSD / OpenBSD）空白标杆验证**：
  - 补齐现有半落地 FreeBSD 的 `kqueue` Netpoller 绑定与 ELF64 链接验证；
  - 选择此前仓库零代码的 **NetBSD 或 OpenBSD** 作为验收标杆，验证「仅新增 1 份 `pal_<os>.lin` 常量表 + 1 条 `target.lin` 配置、零改动核心 `runtime/`/`std/` 逻辑」即可交叉编译通过分层冒烟测试。

#### Phase 3：非 POSIX 自研 OS 外部 PAL（`--target <arch>-custom`）

- [x] **单线程优雅降级与非 `PT_TLS` 模式**：
  - 为原生后端与 `runtime/native/native_gc.lin` 新增单线程模式（复用单线程增量 Mark-Sweep 思路，跳过 STW 挂起信号、`pthread` 锁与 `PAGE_GUARD` 协程栈），并将 `@ThreadLocal` 与 `gGcThread` 降级为普通全局静态变量，消除对宿主 ELF `PT_TLS`（`fs:` / `tpidr_el0`）的硬依赖。
- [x] **外部 PAL 目标 `--target <arch>-custom` 与静态库交付闭环**：
  - 明确与现有目标的边界：`*-none`（`bare`：`IS_BARE=true`） / `wasm32-wasi`（`IS_BARE=false, HAS_FS=true, HAS_THREADS=false`） / `*-custom`（默认 `IS_BARE=false` 单线程、`HAS_THREADS/FS/NET/PROCESS=false`，未声明能力一律由 `SEM065` 编译期拦截，绝不提供虚假运行时桩）；
  - 以 `--emit staticlib`（`.a`）+ 自动/配套 C 头文件 `lin_pal.h`（10 个 `lin_pal_*` C ABI 声明）及参考 `lin_pal_posix_stub.c` 为一等交付物，支持自研 OS 免改编译器直接链接运行完整 GC 与纯 GC 标准库；
  - **硬性验收门禁**：在 CI（Linux/macOS/Windows）实测 `lin build --target x86_64-custom --emit staticlib` + 外部 C 链接 `lin_pal_posix_stub.c` 跑通 GC 分配/回收、`std.json`、`std.crypto` 与 `recover` 端到端闭环，并校验 `.a` 未定义符号严格为 10 个 `lin_pal_*` 契约的子集。

#### 延伸收口：非 POSIX 自研 OS 可选 Tier 1 FS PAL 钩子

- [x] **非 POSIX 自研 OS 可选 Tier 1 FS PAL 钩子（原生编译器自举扩展）**：
  - 在 `runtime/pal/lin_pal.h` 与 `runtime/pal/lin_pal_posix_stub.c`（`-DLIN_PAL_ENABLE_FS`）扩展可选的 8 符号 Tier 1 文件系统 C ABI 契约（`lin_pal_fs_{open,read,write,close,stat,readdir,mkdir,remove}`），默认仍严格保持 `*-custom` Tier 0 最小纯内存契约不变；
  - 通过 `-P pal_fs=true` 按需点亮 `x86_64-custom` / `aarch64-custom` 的 `BuildTarget.HAS_FS` 能力位与 `std/fs/fs_custom.lin` 适配（零 POSIX/libc 外部符号），使非 POSIX 自研 OS 无需实现完整 POSIX 层也能原生接入 `std.fs` 并向原生编译器自举演进。

### M12：高吞吐网络、密码学加速与系统生态底座

目标：补齐只能由 `std` / 运行时提供的底层通用积木（硬件密码学原语、泛型 TLS 流封装、受控原始句柄、Netpoller 协同批量 UDP 与内核零拷贝、动态库加载、GC 细粒度物理页归还与软内存上限、轻量 PGO），为 QUIC、代理网关、插件宿主与高性能网络生态打牢底座。

- [x] **`std.crypto` 导出单块 `AesCipher`（AES-128/256）**：基于现有 `aes.lin` 硬件加速实现导出单块加解密接口，供上层 QUIC、CTR、CMAC 等协议直接复用，避免重写与丢失硬件加速
- [x] **`std.crypto` 高吞吐算法提速**：落地纯 Lin 4-way SIMD ChaCha20、4-block GHASH，并按实测瓶颈补齐 AES-NI / ARMv8 AES 寄存器驻留流水线，全面提升 `std.tls` / `std.http` 及安全生态吞吐
- [x] **`std.tls` 解耦底层流（薄壳泛型 `Stream[S]`）**：保持 TLS 1.3 握手与加密核心非泛型，仅将外层读写抽象为薄壳泛型 `Stream[S]`，支持 Unix Domain Socket、代理隧道与单测 mock 复用且不显著膨胀代码体积
- [x] **`std.net` 受控句柄逃生舱（`AsRawFd()` / `AsRawSocket()`）**：在保持 `SocketInner` 封装的前提下提供受控原始句柄访问，满足系统编程与第三方协议栈底层集成需求
- [x] **`std.net` 批量 UDP（`recvmmsg` / `sendmmsg`）与 `UDP_GSO` / `UDP_GRO`**：与运行时异步 Netpoller 非阻塞读写及唤醒机制协同封装跨平台批量收发 API（非 Linux 平台自动降级为循环收发）
- [x] **`std.net` 内核零拷贝（`sendfile` 与 Linux `splice(2)`）**：与运行时异步 Netpoller 协同封装跨平台文件零拷贝发送（Linux/macOS/FreeBSD `sendfile`、Windows `TransmitFile`）与 Linux `splice(2)` 管道零拷贝转发，降低静态文件服务与代理网关的用户态拷贝开销（暂不做 `io_uring`）
- [x] **GC 物理页细粒度归还与软内存上限（`LIN_MEMLIMIT`）**：在现有整块 chunk 回收基础上补齐空闲 span 级物理页归还（Unix `madvise(MADV_DONTNEED)` / Windows `VirtualFree(MEM_DECOMMIT)`），并新增 `LIN_MEMLIMIT` 环境变量与 `std.runtime.SetMemoryLimit` 软红线以动态拉紧 GC/归还节奏，改善峰值后 RSS 回落与容器/移动端内存受限场景（保持非移动三色 GC，不做分代/压缩）
- [x] **`std.ffi.DynamicLib`（`dlopen` / `LoadLibrary`）**：已完成跨平台动态库加载与 `SymbolAs[F]` 强类型符号查找（Windows `LoadLibraryW` UTF-16 / Unix `dlopen` / 不支持目标 `.Unsupported`），明确仅支持 Windows / macOS / FreeBSD / Android / OHOS / 动态链接 Linux，不适用于默认零 libc 静态 Linux 产物；配套补齐 `FindThirdPartyLinuxExtern` 可达性分析与 DCE 按需 vtable 物化、`std.net`/`std.process` 去 `std.ffi` 解耦，以及四架构 ELF64 第三方 `.so` 自动写入 `DT_RUNPATH = "$ORIGIN"`
- [x] **轻量 PGO（`--opt speed --pgo <cpu.pb.gz>`）与低风险标量循环优化**：复用 `lin profile` 产出的标准 `pprof` `.pb.gz` 采样文件，在 `--opt speed` 中端管线引入热点调用边加权内联、热点 `dyn Trait` 推测去虚化与冷热基本块布局，并顺手补齐 Loop Idiom Recognition（简单字节清零/拷贝循环识别）与纯算术小循环 2×/4× 展开（保持零 LLVM 定位，不做通用自动循环向量化）

### M11：AI-Native 工具链与生产级深化

目标：破除新语言在 Coding Agent 中的冷启动与幻觉门槛，深化 `--opt speed` / `--opt size` 后端性能、大工程包级增量编译、可调试性与现代服务标准库能力。

- [x] **AI-Native 工具链与机器可读闭环**：`lin check` / `lin build` / `lin test` / `lin bench` / `lin targets` 统一支持 `--format json`（精确 span、稳定诊断码与结构化修复建议）；基于 `prelude.lin` 与 `core`/`std` 源码自动生成浓缩版 `llms.txt`（`lin doc --format llms`，零漂移）；内置轻量 `lin mcp`（stdio JSON-RPC 2.0 MCP Server，暴露 `lin_check` / `lin_test` / `lin_inspect` / `lin_doc` / `lin_targets` / `lin_llms` / `lin_audit` / `lin_fix`）
- [x] **静态安全护栏与自动修复（`lin audit` & `lin fix`）**：已完成 `core.audit`（`@audit.NoAlloc`、`@audit.NoBlocking`、`@audit.NoUnsafe`、`@audit.Trust`）与 `lin audit`（`unsafe`/`@Extern`/`no_libc`/能力边界报告、单态化 IR 调用图最短路径 BFS 审计、`lin.toml` `[audit]` 门禁与 `--format text|json|sarif`），以及 `diag.DiagFix` + `lin fix`（`WARN004` 未使用导入、`WARN005` 冗余 `var`、`WARN002`、`WARN003`、`SEM071`、`--unsafe` `WARN001`、多轮收敛与改后校验、`lin check --format json` 内嵌 `fixes`）
- [x] **`--opt speed` / `--opt size` 中端优化管线与内存分配压降升级**：保持 `--opt default` 亚秒级编译不变，完成 `--opt default`/`speed`/`size` 管线分层；深化逃逸分析（放宽循环内单块局部 `GcAlloc` 栈槽复用、64 位未逃逸 `StringBuilder` Header 24B GC 追踪栈化、局部闭包去虚化与死闭包 env 消除）、内联后二次折叠与死分支/死局部槽/死分配消除、`StringBuilder` 拼接解森林（嵌套 `lin_sb_new/build`、`lin_str_concat` 与 `lin_str_concat_n` 拆分为直接追加）、SROA 浮点标量槽推广（`F32`/`F64`）、LICM 只读不变字段外提、BCE 前瞻（`i + k < n`）与递减循环（`j >= 0`），以及四端原生线性扫描循环深度加权溢出与 Copy Hint（暂不做 `List`/`Map` Header 栈上化、图着色重写与 `String` SSO）
- [x] **模块级增量编译缓存与独立编译演进（2A → 2A+ → 2B）**：已完成 2B 终局模块级独立 DAG 编译（动态就绪队列 + `sem` 导出 AST 签名与依赖图 `.lgraph` 快路径），原生四架构（`x86_64`/`aarch64`/`riscv64`/`loongarch64`）输出 `.lmod` 可重定位目标码模块，`wasm32`/`js` 输出 `.lmir` IR 模块，全面接入 `lin build` / `lin test` / `lin bench`，并收口至全局内容寻址 CAS 缓存（`LIN_CACHE_DIR` / OS `lin-build/{mod,runtime,build,test,gen}` + OS Temp）
- [x] **去项目内 `.lin/deps` 副本（直连全局只读包缓存）**：已完成全局内容寻址构建缓存（`LIN_CACHE_DIR` / OS `lin-build/{mod,runtime,build,test,gen}` + OS Temp）与多托管源隔离（`$LIN_HOME/cache/pkg/<host>/<owner>/<repo>/<rev>`），并改造 `manifest` / `lin.lock` / `lin tree` / `LSP` 依赖解析直接引用只读的 `$LIN_HOME/cache/pkg/...` 源码树，彻底消除项目目录下的 `.lin/deps/` 副本拷贝
- [x] **泛型方法按调用点懒单态化（Lazy Generic Method Monomorphization）**：将 `def[T]` 泛型结构体/枚举方法从「随类型急切全量实例化」改为「按调用点（及 `dyn Trait` vtable 构造点）按需实例化」，减少编译耗时与裸机/WASM/JS 产物体积，并自然支持方法级 `where` 条件约束与递归返回类型（顺带消除 `Seq.Enumerate`/`Seq.ToSet` 编译器特判）
- [x] **调试符号与性能剖析深化（PDB / DWARF / `--strip` & `lin profile`）**：已完成 `--strip` 与 `--split-debug` 外置调试符号拆分（PE64、ELF64 `.debug` + `.gnu_debuglink` CRC32 与 `ET_DYN`/`ET_EXEC`、Mach-O `.dSYM` + `Info.plist` + 确定性 `LC_UUID`）；补齐 Windows 原生 `.pdb` 伴随符号（MSF 7.0 + PDB Info + TPI/IPI + DBI + `S_PUB32`/GSI + C13 行号表 + 确定性 SHA-256 GUID）与 PE64 `RSDS` 调试目录（`--pdb` / `--split-debug`，支持交叉编译直出并通过系统 `dbghelp.dll` 验证）；深化 DWARF v4 复合/泛型/枚举/数组/指针类型 DIE、四架构 `DW_AT_frame_base`（`x64`/`arm64`/`rv64`/`la64`）与四架构（`x64`/`arm64`/`rv64`/`la64`）局部变量收集；新增统一 `lin profile` / `lin profile convert` 入口（CPU 采样 + GC 堆分配字节/对象统计、文本/folded/JSON 与纯 Lin `pprof` `.pb.gz` 导出）
- [x] **`--hot-update` 热更新生产化加固（V2 务实收敛版）**：已将全程序禁内联收窄为包/模块/`@HotUpdate`（及 `@file:HotUpdate`）白名单禁内联（消除 `std`/`core` 性能退化与体积膨胀）；六后端与 VM 补齐聚合体 `sret` 返回值支持（含 x64 小聚合体值返回、ARM64 `X8` stub `lin_hot_arm64_call_sret` 及 VM→AOT `sret`）；将全局引用计数升级为 Per-Worker Epoch RCU 与解释器回边安全点（解决持续流量下 `retiredStates` 回收饥饿与紧循环阻塞 `LoadPatch`）；`hot_vm` 改为密集数组查表 + 直传 `argsPtr` + 栈上 `Array[I64, 64]` 虚拟寄存器实现单次调用零堆分配（暂不做 DHE 跨模块污染图、四端自动机器码 Thunk 表与重写 256 指令字节码）
- [x] **`std.process` 非阻塞子进程与 `std.net` Unix Domain Socket 补齐**：已为 `std.process.Command` 补齐 `Stdio`（`Inherit`/`Piped`/`Null`）、非阻塞 `Spawn() -> Child`（`Pid()` / `TryWait()` / `Kill()` / `Wait()` / `Close` 与 `ChildStdin`/`ChildStdout`/`ChildStderr` 管道），为 `std.net` 补齐异步 Netpoller 驱动的 Unix Domain Socket（`UnixListener` / `UnixStream`，`unlinkOnClose` 默认 `true`），并同步补齐 Linux `--no-libc` `kill`/`open` syscall 与 Windows IOCP `AcceptEx` 地址缓冲（288B）
- [x] **现代服务标准库底座补齐**：`std.http` 补齐 SSE 流式读写（`SseReader`/`SseWriter`）、Keep-Alive `Client` 连接池、HTTP Upgrade/Hijack 钩子（`ResponseWriter.Hijack`）与原生 HTTPS 服务端（`ServerConfig.tlsConfig`）；`std.tls` 补齐动态读写超时（`SetReadTimeout`/`SetWriteTimeout`）与极简单证书 TLS 1.3 服务端（`AcceptWith`/`FromPem`，配套 `std.crypto` PKCS#8/SEC1/PKCS#1 私钥解析与 RFC 6979 P-256 / 盲化 RSA-PSS 签名）；`regex` / `log` / `WebSocket` / 高级 TLS 网关特性按库分层规范归属 `grove` 与社区生态
- [x] **内建数值类型扩展（`I128` / `U128` & IEEE 754 `F16`）**：新增 128 位整数（`I128`/`U128`，16B `{lo, hi}` 零 GC 布局、x86_64 `MUL` / ARM64 `UMULH` 硬件加速 + 按需零 GC 乘除/移位/格式化 helper，裸机与宿主机语义一致）与 IEEE 754 `binary16` 半精度浮点（`F16`，ARM64 基线 `FCVT` / x86-64-v3 `F16C` 硬件转换 + 单次舍入零 GC 软回退）；`@Extern`/`@Export` C FFI 边界严格仅放行标准 C 类型，禁止直接暴露 `I128`/`U128`/`F16`（`BF16`/`F128` 留由库层实现）
- [x] **`std.serde` 后续收口（`Array[T, N]` 顶层编解码与 `gen.lin` 收简）**：`std/serde/impls.lin` 已补齐顶层 `def[T, N] Array[T, N]: Serialize/Deserialize where T: ...` 实现与二进制/JSON 顶层/嵌套/零长/路径错误单测，`compiler/tools/gen.lin` 已将普通 `Array[T, N]` 收简至 trait 委托（仅含 `^T` 元素的数组保留内联路径）
- [x] **调度器 `sysmon` 延迟抢 `P`（Go 风格 `handoffp`）**：在现有显式 `runtime.Blocking` 基础上，为任意阻塞 `@Extern`/`CFunc`/跨 DLL FFI 调用增加无锁快路径状态标记与后台监控延迟抢 `P` 移交机制，防止低 `LIN_MAXPROCS` 下未显式包裹 `runtime.Blocking` 的阻塞 FFI 占满全部 `P` 导致协程饥饿
- [x] **迁移 `NatIsBlockingExternSym` 至显式 `@Extern(..., blocking: true)`（并升级 `stage0` 至独立快照仓库）**：`runtime/` 已通过编译器硬防火墙与显式阻塞管理解耦，`std/` 全部阻塞 `@Extern` 声明已显式标注 `blocking: true`，后端 `NatIsBlockingExternSym` 隐式符号白名单已彻底移除

### M10：底层能力深化、架构收口与原生密码学

目标：补齐系统/内核/UEFI 底层原语与硬件指令加速，完成 `core/`/`std/`/`runtime/` 架构收口，并落地零外部依赖的现代密码学与原生 TLS 1.3。

- [x] **内嵌汇编与底层逃生舱**：独立语法 `asm [(...)] { ... }`（Phase 1/2：`${x}` 操作数分配、clobber、callee-saved 保存恢复、`.Pure`/`.NoReturn`、x86_64/ARM64/RV64/LA64 编码）与 `@Naked`；`@Packed`、`@Used`、`@Union`、`@Weak`、`@Cold`、`unsafe Unreachable()`、`core.mem.{Uninit,ReadUnaligned,WriteUnaligned,BitCast}`
- [x] **跨 ABI 调用约定与 64 位 UEFI / 裸机目标**：`@Extern`/`@Export(..., abi: "win64"|"sysv64"|"c")`（x86_64 跨 ABI 传参、shadow 栈帧与 `RSI`/`RDI`/`XMM6..15` 保存恢复）；`x86_64`/`aarch64`/`riscv64`/`loongarch64` 四架构 `-uefi`（PE32+ `.efi`、`Subsystem=10`、零导入表、EDK2 QEMU 实机验证）与 `-none` 静态 ELF64 内核目标
- [x] **运行时 CPU 特性检测与硬件加速**：零 GC `core.cpu` 运行时探测与 `--cpu` 目标基线开关；无分支选择（`CMOVNE`/`CSEL`）、位操作/浮点/周期计数/硬件熵下沉、256-bit SIMD（`core.simd` AVX2+FMA3 与 ARM64/WASM 展开）以及硬件 `CRC32C`、`PCLMULQDQ`/`PMULL`、`AES-NI`/ARMv8 AES 与 `SHA-NI`/ARMv8 SHA-256
- [x] **32 位目标原生指针收口**：将 `ISize`/`USize`/`CSize`/`CSSize`、裸指针 `*T`、托管引用 `^T`、`CFunc`、`AtomicPtr`、`var` 参数、胖指针（8B）与 `String`/`Slice`（16B）在 `wasm32`/`js`/`riscv32`/`thumbv7em` 与 `runtime/hot` VM 全链路收口为原生 32 位地址布局
- [x] **纯 Lin `std.crypto` 与原生 TLS 1.3**：零外部依赖密码学原语（SHA-256/384/512、HMAC/HKDF、AES-GCM、ChaCha20-Poly1305、X25519、Ed25519、RSA、ECDSA P-256/P-384、ASN.1/PEM、X.509 校验）与 `std.tls`（RFC 8446 + 系统根证书加载），接入 `std.http` 实现零 `curl` 依赖原生 HTTPS
- [x] **`prelude.lin` 单一事实源与标准库/运行时收口**：`@Embed` 嵌入 `core/std` `prelude.lin` 直接驱动语义层注册；`@When(...) { ... }` 与平台子文件拆分（`core/`、`std/`、`runtime/native/`）；`std/` 扩展方法划界统一与 `Slice[T]` 原生 `==`/`Eq`；运行时内部符号 `__lin_rt_int_` 命名空间隔离与重复强符号 `BE001` 校验；自动结构化 `Hash`、`DebugString(x)` 与 `@Derive(.Ord, .ToString)`
- [x] **诊断体系与工程 CLI 完善**：全链路纯英文诊断与稳定分层诊断码（`LEX`/`SYN`/`SEM`/`IR`/`BE`/`PKG`）；复合版本约束与 PubGrub/MVS 依赖求解；`lin install`/`uninstall` + 全局源码缓存、`lin tree` 与 `lin doctor`

### M9：外部宿主嵌入、引擎绑定与第三方 Source Generator

目标：完善动态库在外部宿主（如 Godot GDExtension）中的生命周期、FFI 互操作、热更新安全与第三方纯 Lin 代码生成器生态。

- [x] 外部宿主运行时与 FFI 基础设施（`DLL_PROCESS_DETACH` 清理、`std.ffi.GcHandle`、`OffsetOf[T]("field")` 及 C 宿主多线程/GC/`recover`/回调实测）
- [x] 动态库 `--hot-update` 宿主互操作验证与 `@Serialize` 补全（`F32`/`F64`、JSON 转义与 `FromJson`）
- [x] 第三方 Source Generator 插件体系（`[[generators]]`、`lin inspect --format json` 只读语义快照、`std.gen` SDK、内容寻址缓存与防递归保护）

### M8：无 GC / 无运行时嵌入式、多端拓展与生态

目标：在不破坏默认构建极简二进制的前提下，拓展底层嵌入式、移动端原生库、包生态与客户端动态热更新场景。

- [x] `bare` 无运行时裸跑模式（`bare = true`/`--bare`、`@file:Bare`/`@PanicHandler`、`core.{mem,bits,fmt}` 与 `lin init --bare`）
- [x] 单片机裸机目标（`riscv32-none`、`riscv64-none`、`thumbv7em-none` 零工具链后端、`[memory]` 门禁、`--size-report`、`--soft-float`、`@Interrupt`/`@Section`/`@Align`、`.elf`/`.bin`/`.hex`/`.uf2` 与 QEMU E2E）
- [x] 移动端、FreeBSD、RV64、LoongArch64、静态库（`--static`）与 Linux 四架构默认零 libc 纯 syscall 静态模式（`no_libc = true`）
- [x] 工程模板与静态包索引（`owner/name`、SemVer、`lin.lock`、`lin search/info/add/remove/fetch/update/publish`）
- [x] 可选 `--hot-update` 零 JIT 混合热更新模式（全非 bare 平台序言桩、`.lbc` 差量补丁、`std.hot`、`OnReload` 与 `--watch`）
- [x] JavaScript（ES Module `.mjs`）后端（`--target js` / `js-none`，与 WASM32 同构 32 位线性内存 ABI）

### M7：工程体验、调试诊断与编译性能

目标：打通现代调试/诊断工具链并压缩编辑—编译—测试反馈周期。

- [x] 官方 Release 二进制自举切换与彻底移除 C17 后端
- [x] 现代 `lin test`（并行 `-j`、`(cached)`、过滤、`--fail-fast`）与 `lin bench`（多轮统计、`B/op`、`allocs/op`、`--save`/`--compare`）
- [x] 源码片段高亮诊断、基础 Warning 体系（`WARN001`/`WARN002`/`--deny-warnings`）与 `lin doc` 文档生成工具
- [x] 高频基础库首批落地（`core.math`、`std.rand`、`std.encoding`、`std.hash`、`std.http`）与 `unsafe` 指针体验优化
- [x] 三端 DWARF v4 调试信息生成、运行时剖析/竞态检测（`LIN_GCTRACE`/`LIN_HEAPPROF`/`LIN_CPUPROF`/`--race`）
- [x] 编译器 8 子模块重构、整产物内容寻址构建缓存（`.lin/cache/build/`）与前后端编译提速

### M6：实用生态、底层能力与原生交叉编译

目标：补齐实用标准库、纯 Lin 运行时与零外部工具链原生交叉编译。

- [x] 语言表面、模式匹配、泛型/Trait、运算符与并发原语闭环（`?T`/`T ! E`、`match`、`Seq[T]`、`spawn`/`Channel`/`select`）
- [x] 纯 Lin 并发三色 GC（精确栈图 + 混合写屏障）+ M:N 协程调度器 + 异步 Netpoller（IOCP / epoll / kqueue）
- [x] Native 后端与跨平台自举不动点（Windows/Linux x64、Linux/macOS/Windows ARM64、WASM32 与浏览器 Playground）
- [x] 共享库导出（`--shared` / `@Export`）、可读 `panic` 堆栈回溯、LSP 增强与基础 Native IR/寄存器优化

### M1–M5：基础闭环、现代类型系统、标准库与自举

- [x] **M1**：最小可运行闭环（`Lexer → Parser → Sem → Typed IR → C17 + GC`、`lin build/run/check`）
- [x] **M2**：现代类型系统与泛型（`enum`、`trait`/`def`/`dyn Trait`、声明式 `[T]`、闭包、多文件包、`lin fmt/test`）
- [x] **M3**：实用标准库与并发原语（`Option`/`Result`/`String`/`List`/`Map`/`Set`、I/O、`std.reflect`、`Mutex`/`Task`/`Channel`）
- [x] **M4**：Source Generator 编译器插件雏形（只读语义模型、`lin gen`、`@Serialize`）
- [x] **M5**：编译器自举（Stage 1 → Stage 2 等价验收、`lin.toml`、`[workspace]`、`lin lsp` 与 VS Code 插件）
