# Lin 编译器架构

Lin 编译器现已**完全自举**并彻底移除 C17 后端，全平台统一采用零外部工具链（零 gcc / 外部 linker / `codesign`）的原生后端：**Windows x86_64 / ARM64 Native PE64**、**Linux x86_64 / ARM64 Native ELF64**、**macOS ARM64 Native Mach-O 64** 与 **WASM32 Native**（支持 `--target x86_64-windows|aarch64-windows|x86_64-linux|aarch64-linux|aarch64-macos|wasm32-wasi|wasm32-freestanding` 全主流平台 `<arch>-<os>` 交叉编译）。冷启动自举采用上一版官方 Release 原生二进制（经 SHA-256 校验，支持 `LIN_STAGE0` 离线覆盖）。

## 编译管线

```text
  .lin 源码（目录即模块）
     │
     ▼
  1. Syntax          (compiler/syntax/)
     │  词法、递归下降/Pratt 解析与扁平 AST（token / lexer / ast / parser）
     ▼
  2. Source Gen      (compiler/tools/gen.lin)
     │  只读消费声明 AST（如 @Serialize），产出标准 .lin 源码并入管线
     ▼
  3. Sem & Check     (compiler/sem/)
     │  符号收集、类型推导、泛型单态化、Trait/dyn Trait 解析与语义诊断（CheckAll）
     ▼
  4. Typed IR        (compiler/ir/)
     │  布局计算、声明/语句/控制流降级与基础优化（IrProgram）
     ▼
  5. Backend         (compiler/backend/ + compiler/dwarf/ + compiler/target/)
     │  x86_64 / ARM64 / WASM32 / RV32IM 原生代码生成与内置 PE64 / ELF64 / Mach-O 64 链接器
     └─► 内存直出 .exe/.dll / ELF/.so / Mach-O/.dylib / .wasm / RV32 .elf+.bin + 纯 Lin runtime/
```

## 目录与模块职责

| 路径 | 职责 |
| --- | --- |
| `compiler/` | 单包（`compiler/lin.toml`）分层自举编译器：`main.lin`（CLI 入口）、`wasm_playground.lin`（WASM32 浏览器入口）及 8 个单向依赖子模块：`target/`、`manifest/`、`dwarf/`、`syntax/`、`sem/`、`ir/`、`backend/`、`tools/`（`fmt`、`doc`、`gen`、`lsp`） |
| `core/` | 纯 Lin 0-GC 基础库（`core/lin.toml`：`core.math`、`core.mem`、`core.bits`、`core.fmt`） |
| `runtime/` | 纯 Lin 核心运行时（`runtime/*.lin` + `runtime/native/*.lin` + `runtime/wasm/*.lin`） |
| `std/` | 纯 Lin 标准库模块（`std/lin.toml`：`std.path`、`std.fs`、`std.http`、`std.json`、`std.net`、`std.testing` 等） |
| `tests/` | 端到端核心语言回归测试套件（由 `lin test tests` 驱动） |

## 自研极简 Mark-Sweep GC 设计概要

- **分配头**：所有堆对象（`*T`、闭包环境、容器底层缓冲、`String` 数据、装箱 `dyn Trait`、`Channel[T]`、`Mutex[T]`、`Task`）带统一紧凑对象头（`next` 链表指针、`mark` 标记位、静态 `LinTypeDesc` 描述符）。
- **精确根追踪**：采用 `_Thread_local` 轻量影子栈（`LinGcRootFrame` 帧链表）注册活跃指针根，配合多参数调用与表达式临时根自动落盘（`SpillGC`），零平台汇编依赖、严格符合标准 C17。
- **并发协调**：全局分配锁保护堆链表（Windows `SRWLOCK` / POSIX `pthread_mutex_t`），后台 `Task` 活跃期间延迟自动 Sweep，避免多线程竞态与误回收。
- **Native / M:N 运行时（Windows x86_64 与 Linux x86_64 已落地，见 `runtime/native/`）**：
  - **并发三色 GC（`native_gc.lin`）**：基于 `.rdata` 精确 RBP Stack Map 与循环 Safepoint 淘汰影子栈帧链表，Size-Class 8KB Span 分页（Unix `mmap` 按 8KB 对齐）+ 3 级 48-bit `PageMap` 位图回收，配合混合写屏障、阻塞系统调用停顿与后台并发标记线程（Windows Event / POSIX `pthread_cond`）；`pin` 保持为词法 Keep-Alive 根保活作用域（不做分代写屏障与并发搬迁压缩）。
  - **M:N 协程调度器（`native_sched.lin` + `native_netpoll.lin`）**：采用 **`Coro`（协程执行载体）/ `Worker`（OS 线程，含空闲备用池）/ `RunQ`（本地工作窃取队列）** 模型，Windows 下 `Coro` 栈默认 `256KB MEM_RESERVE` + 初始 `8KB` 可读写页与 `PAGE_GUARD` VEH 按需扩页，Linux 下采用 256KB 按需零页 `mmap` + `mprotect(PROT_NONE)` 底部保护页（主线程启动自动将 `RLIMIT_STACK` 提至 16MB，匹配 PE64 16MB 栈保留），隔离每协程 `defer`/`recover`/用户态 `@ThreadLocal`；内置原子三态 `WaitSlot`、调度器集成 Timer 最小堆（精确休眠，`std.time.SleepMillis`/`SleepNanos`）、零 `sysmon` 异步 Netpoller（Windows `IOCP` + Linux `epoll` 边缘触发，接入 `std.net` 读写与超时）、阻塞调用 `RunQ` 移交（`Blocking`）及 `std.runtime`（`Yield`/`WaitSlot`/`Blocking`）。
