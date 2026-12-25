<div align="center">

<img src="site/assets/mascot.svg" alt="Lin 吉祥物" width="116" />

# Lin

**一套简洁语言，通吃全栈原生开发。**

[![Release](https://img.shields.io/github/v/release/linlang-dev/lin?style=flat-square&color=007ACC)](https://github.com/linlang-dev/lin/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/linlang-dev/lin/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/linlang-dev/lin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)
![QQ 交流群](https://img.shields.io/badge/QQ_%E4%BA%A4%E6%B5%81%E7%BE%A4-344360090-29A8FF?style=flat-square)

[**官网与在线试跑**](https://linlang-dev.github.io/lin/) · [**用户手册**](https://linlang-dev.github.io/lin/guide/) · [**API 文档**](https://linlang-dev.github.io/lin/docs/) · [**包索引**](https://linlang-dev.github.io/packages/) · [**Awesome Lin**](https://github.com/lin-community/awesome-lin) · [**发布下载**](https://github.com/linlang-dev/lin/releases)

[English](README.md) | 简体中文

</div>

---

**Lin** 是一门**面向全栈开发的通用原生编程语言**——编译极快、心智简洁、已完成纯 Lin 自举。

编译器 100% 使用 Lin 编写，**无需安装 `gcc`、`clang`、NDK、Xcode 或任何系统链接器**，单个二进制即可从任意宿主直出 **29 个目标平台** 的可执行文件、动态库（`--shared`）与静态库（`--static`）：覆盖 **游戏客户端（原生 AOT + 线上热更新）**、**高并发后端（M:N 协程 + 默认零 libc 静态 Linux `x64`/`ARM64`/`RISC-V 64`/`LoongArch64`）**、**跨端移动与 Web 共享库（Android / OHOS / iOS / WASM32 / ES Module JS）**、**64 位 UEFI 应用与裸机内核**，以及按需下潜的 **嵌入式裸机（RISC-V 32/64 / ARM Cortex-M）**。

## 全栈应用场景

| 场景 | 核心能力 | 典型产物 |
| :--- | :--- | :--- |
| **游戏客户端与交互应用** | 默认原生 AOT 满速 + 三色并发 GC 低停顿；按包开启 `--hot-update` 后可用 `lin patch` 下发 KB 级零 JIT `.lbc` 字节码补丁（支持 `std.hot.OnReload` UI 刷新与 `--watch` 开发期热重载） | `.exe` / `.dll` / `.so` / `.dylib` / `.a` + `.lbc` |
| **高并发后端、CLI 与云原生** | Work-Stealing M:N 协程 + 高速 `Channel`/`select` + 原生 IOCP/epoll/kqueue 异步网络 + 零依赖 TLS 1.3（`std.tls`/`std.crypto`）与 HTTP/HTTPS/SSE（`std.http`）；Linux `x64`/`ARM64`/`RISC-V 64`/`LoongArch64` 默认纯 syscall 零 `libc.so.6` 静态单文件，`FROM scratch` 直接运行 | 静态单文件 ELF64 / PE64 / Mach-O |
| **跨端移动、桌面与 Web 共享核** | 零 NDK / Xcode，任意宿主机直出 Android（16KB 对齐 `.so`）、OpenHarmony（`aarch64`/`riscv64`/`loongarch64`）、iOS/模拟器（`.a`/`.dylib`）、Windows/macOS/FreeBSD、WASM32 与 ES Module JS（`.mjs`），协议与核心逻辑全端复用 | 16KB 对齐 `.so` / `__.SYMDEF` `.a` / `.wasm` / `.mjs` |
| **底层 FFI、UEFI 与嵌入式裸机** | 日常业务零借用检查心智负担；需要极致确定性或写固件/内核时通过 `@NoGC`、`unsafe`、`fixed`、`asm`、跨 ABI `@Extern`/`@Export`、`@Embed` 与 `bare = true` 按需下潜 | UEFI `.efi` / 内核 `.elf` / RISC-V & Cortex-M `.elf` / `.bin` / `.hex` / `.uf2` |

## 语法一览

```lin
import std.http
import std.json
import std.net
import std.serde

@serde.Serializable
struct Health {
	pub status: String
	pub version: String
}

fun Handle(req: http.Request) -> http.Response {
	match req.path {
		"/health" => http.Response.Json(json.Encode(Health{ status: "ok"; version: "0.21.3" }).Ok() ?? "{}")
		_ => http.Response.Ok("Hello from Lin!")
	}
}

pub fun Main() -> I64 {
	let addr = net.SocketAddr.New(net.IpAddr.UnspecifiedV4(), 8080u16)
	var srv = match http.Server.Bind(addr, http.ServerOptions{}) {
		.Ok(s) => s
		.Err(e) => { Println("bind error: ${e}"); return 1 }
	}
	defer { srv.Close() }
	// 每个连接由轻量 M:N 协程承载，并发 GC 自动回收
	match srv.Serve(Handle) {
		.Ok(_) => 0
		.Err(e) => { Println("serve error: ${e}"); 1 }
	}
}
```

## 核心特性

- **零 JIT 混合热更新（`--hot-update`）**：默认 0 性能开销；在 `lin.toml` 中按包声明 `hot_update = true` 后，使用 `lin build --hot-update --emit-meta base.linmeta` 构建原生基线，通过 `lin patch --baseline base.linmeta -o fix.lbc` 自动执行 ABI 静态校验并产出带 SHA-256 校验的 KB 级差量 `.lbc` 补丁；运行时通过 `std.hot`（`LoadPatch` / `OnReload` / `RevertAll`）或 C FFI 加载，开发期支持 `lin run --hot-update --watch` 秒级热重载。
- **值语义 + 并发三色 GC**：小结构体默认栈拷贝，托管堆分配显式写 `box`；内置精确栈图与混合写屏障的三色并发标记清除 GC，无借用检查器心智负担。
- **简洁现代的类型系统**：可空 `?T`、显式错误流 `T ! E`（`try` / `?.` / `??`）、穷尽 `match`、`trait` 与动态分发 `dyn Trait`、声明处单次检查泛型 `[T]`、闭包、硬件加速扩展标量（`F16`、`I128`、`U128`）、`@Derive(.Ord, .ToString)`、`@serde.Serializable` 无反射代码生成与 `defer`。
- **高速 M:N 协程并发**：轻量协程（`spawn -> Task[T]`）、高速 `Channel[T]`（`runnext` 直传 + 批量 Work-Stealing）、多路 `select`、定时器及原生异步 Netpoller（`IOCP` / `epoll` / `kqueue`）。
- **零外部工具链 29 目标交叉编译**：单二进制直出 **Windows（x64/ARM64）/ Linux（x64/ARM64/RISC-V 64/LoongArch64 默认零 libc 静态单文件，支持 `no_libc = true` 门禁）/ FreeBSD（x64/ARM64）/ macOS ARM64 / Android（ARM64/x64 16KB 对齐）/ OHOS（ARM64/RISC-V 64/LoongArch64）/ iOS & 模拟器 / WASM32（`wasm32-wasi`/`wasm32-none`）/ JavaScript ES Module（`js`）/ 4 架构 64 位 UEFI（`x64`/`ARM64`/`RISC-V 64`/`LoongArch64-uefi` `.efi`）/ 64 位裸机内核（`x64`/`ARM64`/`RISC-V 64`/`LoongArch64-none` `.elf`）/ RISC-V 32 裸机 / ARM Cortex-M**，全平台接入共享 IR 可达性 DCE 瘦身。
- **显式底层逃生舱与 `bare` 模式**：`unsafe`、`@file:Unsafe`、`*T`（`Ptr[T]`）、`fixed`、`@NoGC`、内联 `asm`（Phase 2 寄存器操作数、clobber、`.byte`/`.hword`/`.word`）、`@Embed`（分级编译期资源嵌入与零 GC `core.embed.Fs`）、并发安全模块级 `let` 全局声明、`bare = true` / `--bare`（`--soft-float`、`--size-report`、`[memory]` Flash/RAM 门禁、真 `.bss`、`@Naked`/`@Interrupt`/`@Section`/`@Align`/`@Weak`/`@Cold`/`@PanicHandler`、直出 `.efi`/`.elf`/`.bin`/`.hex`/`.uf2`）、跨 ABI `@Extern` / `@Export`（`abi: "c"|"win64"|"sysv64"`）、`@ReprC`，以及零 OS 依赖的 `core` 基础库（`core.ffi`、`core.alloc`、`core.sort`、`core.atomic`、`core.sync`、`core.buf`、`core.arch`、`core.cpu`、`core.mmio`、`core.fmt`、`core.embed`、`core.math`、`core.mem`、`core.bits`、`core.simd`、`core.hint`）。
- **开箱即用的一体化工具链与标准库**：
  - `lin build` / `lin run` / `lin patch`：128-bit 内容寻址增量缓存、29 目标交叉编译（支持 `lin run --target js|wasm32-wasi`）与热更补丁工具链
  - `lin test` / `lin bench`：多包并行与缓存测试 `(cached)`（支持 `--target wasm32-wasi` / `--target js`）、多轮统计基准（`Median`、`B/op`、`allocs/op`、`--save` / `--compare`）
  - `lin init`、`lin targets` 和 `lin clean` 分别用于初始化工程、查看目标能力和清理本地构建产物。
  - [Grove](https://github.com/lin-community/grove) 在工具链自带的 `core` 和 `std` 之上提供日期计算、HTTP、命令行、配置加载等常用能力，由社区独立发布。运行 `lin add lin-community/grove` 后即可[按需导入模块](https://linlang-dev.github.io/lin/#libraries)。
  - 通过 [Lin 包索引](https://linlang-dev.github.io/packages/) 或 `lin search grove` 查找依赖，用 `lin info lin-community/grove` 查看详情。提交 `lin.lock` 后用 `lin fetch` 恢复依赖，`lin update` 在约束内升级。用 `lin install owner/name [--bin 命令名]` 独立安装命令行工具。访问远端包需要 Git 和 curl。
  - `lin doc` / `lin fmt [--check]` / `lin gen` / `lin lsp` / `lin inspect` / `lin mcp`：离线 HTML/Markdown/LLM（`--format llms`）API 文档、递归格式化与 CI 校验、代码生成、内置 LSP（含 VS Code 扩展）、统一 `--format json` 机器可读信封与内置 stdio MCP 服务
  - **实用 `std` 标准库**：`std.hot`、`std.crypto`、`std.tls`（纯 Lin TLS 1.3 客户端与服务端）、`std.http`（HTTP/1.1 与原生 HTTPS 客户端/服务端、Keep-Alive 连接池、SSE、`Hijack` 协议升级）、`std.net`（TCP/UDP + 纯 Lin DNS）、`std.sync`（`Once`/`Lazy`/`WaitGroup`/`RwLock`）、`std.json`、`std.bytes`、`std.encoding`、`std.hash`、`std.fs`、`std.path`、`std.process`、`std.time`、`std.rand`、`std.runtime`、`std.testing`（完整示例见 [`examples/static_server`](examples/static_server)）
  - **调试与观测**：源码高亮诊断、三端 DWARF v4（`gdb` / `lldb`）、`LIN_GCTRACE=1`、`LIN_HEAPPROF` / `LIN_CPUPROF`、`--race` 与 `std.runtime.DumpTasks()`。

## 下载安装

### 一键安装脚本（推荐）

自动识别系统与架构（含 Windows x64/ARM64、Linux x64/ARM64/RV64/LoongArch64、macOS ARM64），完成 SHA-256 校验、安装至 `~/.lin` 并自动配置 `PATH`：

**Linux、macOS、WSL 或 Windows 上的 Git Bash**
```bash
curl -fsSL https://linlang-dev.github.io/lin/install.sh | sh
```

**Windows PowerShell**
```powershell
irm https://linlang-dev.github.io/lin/install.ps1 | iex
```

**Windows Nushell**

```nu
^powershell.exe -NoProfile -Command 'irm https://linlang-dev.github.io/lin/install.ps1 | iex'
```

Git Bash、MSYS2 和 Nushell 会调用 Windows 安装器。WSL 使用 Linux 版。重新打开终端后执行 `lin version` 验证安装。

### 手动下载

也可以前往 [GitHub Releases](https://github.com/linlang-dev/lin/releases/latest) 直接下载零依赖原生压缩包：

- **Windows x86_64 / ARM64**：`lin-<ver>-windows-x86_64.zip` / `lin-<ver>-windows-aarch64.zip`
- **Linux x86_64 / ARM64 / RISC-V 64 / LoongArch64**：`lin-<ver>-linux-<arch>.tar.gz`
- **macOS ARM64**：`lin-<ver>-macos-aarch64.tar.gz`
- **VS Code 扩展**：`lin-<ver>-vscode.vsix`

安装完成后验证：

```bash
lin --version
lin targets
lin run hello.lin
```

## 从源码构建

冷启动自举通过带 SHA-256 校验的官方 Release 原生二进制（缓存于 `.lin/bootstrap/`，支持 `LIN_STAGE0` 离线覆盖）完成，使用 [`just`](https://github.com/casey/just) 运行日常开发命令：

```bash
just build        # 使用已校验的 stage0 原生编译器构建 .lin/bin/lin
just test         # 日常秒级并行 + 缓存测试（支持 `just test std.path -v`）
just bench        # 运行基准测试
just docs         # 生成离线 HTML API 文档至 site/docs/
just check        # 提交前终检与 CI 门禁：stage1 == stage2 自举不动点校验 + stage2 全量测试
```

## 文档

- 语言规范：[docs/spec.md](docs/spec.md)（[English](docs/spec.en.md)）
- 设计决策与否决记录：[docs/decisions.md](docs/decisions.md)
- 迭代路线图：[docs/roadmap.md](docs/roadmap.md)
- 编译器架构：[docs/architecture.md](docs/architecture.md)
- 生态导航与缺失清单：[awesome-lin](https://github.com/lin-community/awesome-lin)
- 贡献指南：[CONTRIBUTING.zh-CN.md](CONTRIBUTING.zh-CN.md)
- 工程协作与提交约定：[AGENTS.md](AGENTS.md)

## 开源协议

本项目基于 [Apache License 2.0](LICENSE) 开源。
