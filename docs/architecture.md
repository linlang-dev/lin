# Lin 编译器架构

Lin 编译器现已**完全自举**并彻底移除 C17 后端，全平台统一采用零外部工具链（零 gcc / 外部 linker / `codesign`）的原生后端：**Windows x86_64 / ARM64 Native PE64**、**Linux / Android / OHOS x86_64 / ARM64 Native ELF64**、**macOS / iOS / iOS Simulator ARM64 Native Mach-O 64**、**WASM32 Native** 与 **RISC-V 32（RV32IM）裸机 ELF32 / raw `.bin`**（支持 `--target x86_64-windows|aarch64-windows|x86_64-linux|aarch64-linux|aarch64-android|x86_64-android|aarch64-ohos|aarch64-macos|aarch64-ios|aarch64-iossim|wasm32-wasi|wasm32-none|riscv32-none` 交叉编译与 `--shared` / `shared = true` 动态库直出）。冷启动自举采用上一版官方 Release 原生二进制（经 SHA-256 校验，支持 `LIN_STAGE0` 离线覆盖）。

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
| `core/` | 纯 Lin 无 GC / 零 OS 基础库（`core/lin.toml`，`bare = true`：`core.math`、`core.mem`、`core.bits`、`core.fmt`） |
| `runtime/` | 纯 Lin 核心运行时（`runtime/*.lin` + `runtime/native/*.lin` + `runtime/wasm/*.lin`） |
| `std/` | 纯 Lin 标准库模块（`std/lin.toml`：`std.path`、`std.fs`、`std.http`、`std.json`、`std.net`、`std.testing` 等） |
| `tests/` | 端到端核心语言回归测试套件（由 `lin test tests` 驱动） |

## 并发三色 GC、M:N 调度器与 `bare` 无运行时架构

- **并发三色标记-清除 GC（`runtime/native/native_gc.lin`）**：基于 `.rdata` 精确栈图（Stack Map）与循环 Safepoint 精准追踪托管指针根；采用 Size-Class 8KB Span 分页（Unix `mmap` 按 8KB 对齐）+ 3 级 48-bit `PageMap` 位图回收，配合混合写屏障、阻塞系统调用停顿与后台并发标记线程（Windows Event / POSIX `pthread_cond`）；`pin` 保持为词法 Keep-Alive 根保活作用域（不做分代写屏障与并发搬迁压缩）。
- **M:N 协程调度器与异步 Netpoller（`runtime/native/native_sched.lin` + `native_netpoll.lin`）**：采用 **`Coro`（协程执行载体）/ `Worker`（OS 线程，含空闲备用池）/ `RunQ`（本地工作窃取队列）** 模型，Windows 下 `Coro` 栈默认 `256KB MEM_RESERVE` + 初始 `8KB` 可读写页与 `PAGE_GUARD` VEH 按需扩页，Linux / macOS 下采用 256KB 按需零页 `mmap` + `mprotect(PROT_NONE)` 底部保护页，隔离每协程 `defer`/`recover`/用户态 `@ThreadLocal`；内置原子三态 `WaitSlot`、调度器集成 Timer 最小堆（精确休眠，`std.time.SleepMillis`/`SleepNanos`）、零 `sysmon` 异步 Netpoller（Windows `IOCP` + Linux `epoll` + macOS `kqueue`，接入 `std.net` 读写与超时）、阻塞调用 `RunQ` 移交（`Blocking`）及 `std.runtime`（`Yield`/`WaitSlot`/`Blocking`）。
- **`bare` 无运行时裸跑模式（`lin.toml` `bare = true` / `--bare`）**：彻底跳过 GC、写屏障、Safepoint、Stack Map 与 M:N 调度器链接，`Main` 退化为普通同步入口函数，语义期强制 `@NoGC` 与禁用 `Print`/`Println`/`Assert`（`SEM065`）；`panic` 默认触发硬件 trap 或交由全局唯一的 `@PanicHandler` 接管，支持桌面极简无运行时二进制、WASM32 (`wasm32-none`) 与 RISC-V 32 (`riscv32-none`) 裸机固件。
