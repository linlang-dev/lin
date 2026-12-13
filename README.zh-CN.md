<div align="center">

# Lin

**写起来像脚本，编译只需秒级，跑起来是零依赖纯正原生。**

[![Release](https://img.shields.io/github/v/release/mogud/lin?style=flat-square&color=7F52FF)](https://github.com/mogud/lin/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/mogud/lin/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/mogud/lin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)

[**官网与在线试跑**](https://mogud.github.io/lin/) · [**用户手册**](https://mogud.github.io/lin/guide/) · [**API 文档**](https://mogud.github.io/lin/docs/) · [**发布下载**](https://github.com/mogud/lin/releases)

[English](README.md) | 简体中文

</div>

---

**Lin** 是一门**编译极快、心智简洁、已完成纯 Lin 自举**的应用级编程语言。

编译器 100% 使用 Lin 编写，**无需安装 `gcc`、`clang`、NDK、Xcode 或任何系统链接器**，单二进制即可从任意宿主直接从内存交叉编译覆盖 **桌面/服务器（Windows、默认零 libc 纯静态 Linux、FreeBSD、macOS）**、**移动端（Android、OpenHarmony / OHOS、iOS 与模拟器）**、**Web（WASM32）** 与 **嵌入式裸机（RISC-V 32/64、ARM Cortex-M）**，并原生直出可执行文件、动态库（`--shared`）与静态库（`--static`）。

## 语法一览

```lin
type UserId = I64

struct User {
	pub id: UserId
	pub name: String
}

enum LoadErr {
	NotFound(UserId)
}

fun FindUser(id: UserId, name: ?String) -> *User ! LoadErr {
	if id <= 0 { return .Err(.NotFound(id)) }
	.Ok(box User{ id: id; name: name ?? "guest" })
}

pub fun Main() -> I64 {
	let user: ?*User = match FindUser(42, .Some("Lin")) {
		.Ok(u) => .Some(u)
		.Err(_) => .None
	}
	Println("Hello, ${user?.name ?? "world"}!")
	0
}
```

## 核心特性

- **零外部工具链全平台交叉编译**：单个 `lin` 即可从任意宿主直出 **Windows / Linux / FreeBSD / macOS / Android（16KB 对齐）/ OHOS / iOS / WASM32 / RISC-V 32 & 64 / ARM Cortex-M** 的可执行文件、动态库（`--shared` / `shared = true` → `.dll`/`.so`/`.dylib`）与静态库（`--static` / `static = true` → `.a`/`.lib`）。
- **Linux 双架构默认零 libc 纯静态单文件**：`x86_64-linux` 与 `aarch64-linux` 满血并发 GC + M:N 协程运行时均默认直接调用 Linux 内核 syscall（`clone`/`futex`/`epoll`/`mmap`/`getdents64`），彻底零 `libc.so.6` 依赖，从 CentOS 7 到 Alpine / Docker `FROM scratch` 通跑（并支持 `lin.toml` `no_libc = true` / `--no-libc` 硬门禁）。
- **值语义 + 并发三色 GC**：小结构体默认栈拷贝，需要托管堆分配时显式写 `box`；运行时内置精确栈图与混合写屏障的并发三色标记清除 GC。
- **简洁现代的类型系统**：可空类型 `?T`、错误流 `T ! E`（配合 `try` / `?.` / `??`）、穷尽 `match`、`trait`、声明处单次检查泛型 `[T]`、闭包与 `defer`。
- **结构化 M:N 协程并发**：轻量协程（`spawn -> Task[T]`）、类型化通道 `Channel[T]`（`Sender` / `Receiver`）、多路 `select`、定时器及原生异步 Netpoller（`IOCP` / `epoll` / `kqueue`）。
- **显式隔离的底层逃生舱与 `bare` 无运行时模式**：`unsafe { ... }`、`@file:Unsafe` / `unsafe = true`、`RawPtr[T]`（`as` 转换与指针步进）、`pin`、`@NoGC` / `@file:NoGC`、`bare = true` / `--bare` 无运行时裸跑模式与 `@PanicHandler`、`@Extern` / `@ReprC`、Volatile 读写，以及零 OS 依赖的无 GC `core` 基础库（`core.math`、`core.mem`、`core.bits`、`core.fmt`）。
- **开箱即用的一体化工具链**：
  - `lin build` / `lin run`：128-bit 内容寻址增量构建缓存与跨平台交叉编译（`--target`）
  - `lin test`：多包并行调度、Go 式测试结果缓存 `(cached)`、点号模块/用例过滤（如 `lin test std.path.TestPathIsAbs`）
  - `lin bench`：多轮统计采样（`Median`、`+/-`、`B/op`、`allocs/op`）、`b.Run` 子基准与 `--save` / `--compare` 基线对比
  - `lin doc`：离线 HTML / Markdown API 文档生成器（支持全局命令面板搜索与深浅主题切换）
  - `lin init` / `lin fetch`：全套工程模板（`--bin` / `--lib` / `--bare` / `--shared` / `--static`）、Git 依赖锁定（`lin.lock`）与 `owner/name` 静态包索引（[`mogud/lin-index`](https://mogud.github.io/lin-index/)）
  - **实用标准库 `std`**：`std.cli`（`FlagSet`）、`std.log`（`Logger`）、`std.sync`（`Once`/`Lazy`/`WaitGroup`）、`std.net`（TCP/UDP + 纯 Lin RFC 1035 DNS）、`std.http`（HTTP/1.1 服务与 HTTP/HTTPS URL 客户端）、`std.json`、`std.encoding`（Hex/Base64/URL）、`std.hash`、`std.fs`、`std.path`、`std.time`、`std.rand`、`std.testing`（完整示例见 [`examples/static_server`](examples/static_server)）
  - **调试与诊断**：源码高亮报错与警告（`WARN001` / `WARN002`）、三端 DWARF v4（支持 `gdb` / `lldb` 断点、堆栈与局部变量）、`LIN_GCTRACE=1`、`LIN_HEAPPROF=<out.folded>`、`LIN_CPUPROF=<out.folded>`、`--race` 与 `std.runtime.DumpTasks()`。

## 下载安装

前往 [GitHub Releases](https://github.com/mogud/lin/releases/latest) 下载对应平台的零依赖原生压缩包：

- **Windows x86_64**：`lin-<ver>-windows-x86_64.zip`
- **Linux x86_64**：`lin-<ver>-linux-x86_64.tar.gz`
- **macOS ARM64**：`lin-<ver>-macos-aarch64.tar.gz`
- **VS Code 扩展**：`lin-<ver>-vscode.vsix`

解压后将 `bin/` 加入 `PATH` 即可使用：

```bash
lin --version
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

- 语言核心规范与边界：[docs/spec.md](docs/spec.md)
- 迭代路线图：[docs/roadmap.md](docs/roadmap.md)
- 编译器架构：[docs/architecture.md](docs/architecture.md)
- 工程协作与提交约定：[AGENTS.md](AGENTS.md)

## 开源协议

本项目基于 [Apache License 2.0](LICENSE) 开源。
