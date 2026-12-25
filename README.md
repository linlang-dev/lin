<div align="center">

<img src="site/assets/mascot.svg" alt="Lin Mascot" width="116" />

# Lin

**One clean language, across the entire native stack.**

[![Release](https://img.shields.io/github/v/release/linlang-dev/lin?style=flat-square&color=007ACC)](https://github.com/linlang-dev/lin/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/linlang-dev/lin/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/linlang-dev/lin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)
![QQ Group](https://img.shields.io/badge/QQ_Group-344360090-29A8FF?style=flat-square)

[**Website & Playground**](https://linlang-dev.github.io/lin/) · [**User Guide**](https://linlang-dev.github.io/lin/guide/) · [**API Docs**](https://linlang-dev.github.io/lin/docs/) · [**Package Index**](https://linlang-dev.github.io/packages/) · [**Awesome Lin**](https://github.com/lin-community/awesome-lin) · [**Releases**](https://github.com/linlang-dev/lin/releases)

English | [简体中文](README.zh-CN.md)

</div>

---

**Lin** is a **general-purpose, full-stack native programming language** — fast to compile, ergonomic to write, and 100% self-hosted in Lin.

With **zero external `gcc`, `clang`, NDK, Xcode, or system linker**, a single `lin` binary cross-compiles directly from memory to **29 targets** as executables, shared libraries (`--shared`), and static libraries (`--static`) — spanning **hot-updatable game clients**, **high-concurrency zero-libc Linux backends** (`x86_64`/`aarch64`/`riscv64`/`loongarch64`), **cross-platform mobile & Web shared libraries** (including WASM32 & ES Module JS), **64-bit UEFI applications & freestanding kernels**, and opt-in **bare-metal embedded firmware**.

## Full-Stack Use Cases

| Domain | What Lin Brings | Typical Outputs |
| :--- | :--- | :--- |
| **Game Clients & Interactive Apps** | Full-speed native AOT + low-pause concurrent tri-color GC; opt into `--hot-update` per package to ship KB-sized zero-JIT `.lbc` bytecode patches via `lin patch` (App Store friendly, `std.hot.OnReload` UI hooks, `--watch` dev live reload) | `.exe` / `.dll` / `.so` / `.dylib` / `.a` + `.lbc` |
| **High-Concurrency Backends & Cloud** | Work-stealing M:N coroutines, fast `Channel`/`select`, native IOCP/epoll/kqueue netpoller, zero-dependency TLS 1.3 (`std.tls`/`std.crypto`), `std.http` (HTTP/1.1 + HTTPS + SSE + Keep-Alive pool), `std.net`/`std.json`/`std.sync`; Linux `x64`/`ARM64`/`RISC-V 64`/`LoongArch64` default to zero-libc static binaries ready for `FROM scratch` | Static ELF64 / PE64 / Mach-O |
| **Cross-Platform Mobile, Desktop & Web** | Zero NDK or Xcode — cross-compile from any host to 16KB-aligned Android `.so`, OpenHarmony (`aarch64`/`riscv64`/`loongarch64`), iOS/Simulator `.a`/`.dylib`, Windows/macOS/FreeBSD, WASM32, and ES Module JS (`.mjs`) so protocols & core logic stay 100% shared | 16KB `.so` / `__.SYMDEF` `.a` / `.wasm` / `.mjs` |
| **Low-Level FFI, UEFI & Bare-Metal** | Zero borrow-checker friction in everyday code; drop into `@NoGC`, `unsafe`, `fixed`, `asm`, cross-ABI `@Extern`/`@Export`, `@Embed`, and `bare = true` whenever you need deterministic hot paths, engine bindings, UEFI apps, OS kernels, or MCU firmware | UEFI `.efi` / Kernel `.elf` / RISC-V & Cortex-M `.elf` / `.bin` / `.hex` / `.uf2` |

## Quick Taste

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
	// Each connection runs on a lightweight M:N coroutine with concurrent GC
	match srv.Serve(Handle) {
		.Ok(_) => 0
		.Err(e) => { Println("serve error: ${e}"); 1 }
	}
}
```

## Key Features

- **Zero-JIT Hybrid Hot Update (`--hot-update`)**: Zero overhead on normal builds; opt in per package via `hot_update = true` in `lin.toml`, build the baseline with `lin build --hot-update --emit-meta base.linmeta`, and generate ABI-verified, SHA-256-checked KB-sized `.lbc` delta patches with `lin patch --baseline base.linmeta -o fix.lbc`. Load or roll back live via `std.hot` (`LoadPatch` / `OnReload` / `RevertAll`) or C FFI, and use `lin run --hot-update --watch` for instant reload during development.
- **Value Semantics + Concurrent Tri-Color GC**: Small structs copy by value on the stack; opt into GC heap allocation explicitly with `box`. Backed by a concurrent tri-color mark-sweep GC with precise stack maps and hybrid write barriers — no borrow-checker friction.
- **Ergonomic Type System**: Nullable `?T`, typed error flows `T ! E` (`try` / `?.` / `??`), exhaustive `match`, traits & dynamic dispatch `dyn Trait`, declaration-site generics `[T]`, closures, hardware-accelerated extended scalars (`F16`, `I128`, `U128`), `@Derive(.Ord, .ToString)`, reflection-free `@serde.Serializable` codegen, and `defer`.
- **Fast M:N Coroutine Concurrency**: Lightweight coroutines (`spawn -> Task[T]`), high-throughput `Channel[T]` (`runnext` handoff + batch work-stealing), multi-way `select`, timers, and native async Netpoller (`IOCP` / `epoll` / `kqueue`).
- **Zero-Toolchain 29-Target Cross-Compilation**: One binary targets **Windows (x64/ARM64)**, **Linux (x64/ARM64/RISC-V 64/LoongArch64 default zero-libc static ELF64 with `no_libc = true` CI gate)**, **FreeBSD (x64/ARM64)**, **macOS ARM64**, **Android (ARM64/x64, 16KB aligned)**, **OHOS (ARM64/RISC-V 64/LoongArch64)**, **iOS & Simulator**, **WASM32 (`wasm32-wasi`/`wasm32-none`)**, **JavaScript ES Module (`js`)**, **64-bit UEFI (`x64`/`ARM64`/`RISC-V 64`/`LoongArch64` `.efi`)**, **64-bit freestanding kernels (`x64`/`ARM64`/`RISC-V 64`/`LoongArch64-none` `.elf`)**, **RISC-V 32 bare-metal**, and **ARM Cortex-M** — with whole-program reachability DCE across all targets.
- **Explicit Low-Level Escape Hatch & `bare` Mode**: `unsafe`, `@file:Unsafe`, `*T` (`Ptr[T]`), `fixed`, `@NoGC`, inline `asm` (Phase 2 register operands, clobbers, `.byte`/`.hword`/`.word`), `@Embed` (compile-time file/directory embedding + zero-GC `core.embed.Fs`), thread-safe module-level `let` globals, `bare = true` / `--bare` (`--soft-float`, `--size-report`, `[memory]` Flash/RAM checks, `SHT_NOBITS` `.bss`, `@Naked`/`@Interrupt`/`@Section`/`@Align`/`@Weak`/`@Cold`/`@PanicHandler`, `.efi`/`.elf`/`.bin`/`.hex`/`.uf2`), cross-ABI `@Extern`/`@Export` (`abi: "c"|"win64"|"sysv64"`), `@ReprC`, and the zero-OS `core` library (`core.ffi`, `core.alloc`, `core.sort`, `core.atomic`, `core.sync`, `core.buf`, `core.arch`, `core.cpu`, `core.mmio`, `core.fmt`, `core.embed`, `core.math`, `core.mem`, `core.bits`, `core.simd`, `core.hint`).
- **Batteries-Included Toolchain & `std` Library**:
  - `lin build` / `lin run` / `lin patch` — 128-bit content-addressed build cache, 29-target cross-builds (plus `lin run --target js|wasm32-wasi`) & hot-patch tooling
  - `lin test` / `lin bench` — parallel + cached test runner `(cached)` (supports `--target wasm32-wasi` & `--target js`), multi-sample benchmarks (`Median`, `B/op`, `allocs/op`, `--save` / `--compare`)
  - `lin init`, `lin targets` and `lin clean` cover project templates, target capabilities and local artifacts.
  - [Grove](https://github.com/lin-community/grove) extends the bundled `core` and `std` libraries with independently released modules for date calculations, HTTP, CLI tools, configuration and more. Run `lin add lin-community/grove` and [try a module](https://linlang-dev.github.io/lin/#libraries).
  - Browse the [Lin package index](https://linlang-dev.github.io/packages/) or use `lin search grove` and `lin info lin-community/grove`. Commit `lin.lock` and use `lin fetch` to reproduce dependencies or `lin update` for compatible upgrades. Install commands separately with `lin install owner/name [--bin command]`. Remote packages require Git and curl.
  - `lin doc` / `lin fmt [--check]` / `lin gen` / `lin lsp` / `lin inspect` / `lin mcp` — offline HTML/Markdown/LLM (`--format llms`) API docs, recursive formatter & CI check, codegen, built-in LSP (with VS Code extension), unified `--format json` machine envelopes, and built-in stdio MCP server for AI coding agents
  - **Batteries-Included `std`**: `std.hot`, `std.crypto`, `std.tls` (pure-Lin TLS 1.3 client & server), `std.http` (HTTP/1.1 & native HTTPS client/server, Keep-Alive pool, SSE, `Hijack` upgrades), `std.net` (TCP/UDP + pure-Lin DNS), `std.sync` (`Once`, `Lazy`, `WaitGroup`, `RwLock`), `std.json`, `std.bytes`, `std.encoding`, `std.hash`, `std.fs`, `std.path`, `std.process`, `std.time`, `std.rand`, `std.runtime`, `std.testing` (see [`examples/static_server`](examples/static_server))
  - **Diagnostics & Debugging**: Source-highlighted errors & warnings, PE64/ELF64/Mach-O DWARF v4 (`gdb` / `lldb`), `LIN_GCTRACE=1`, `LIN_HEAPPROF` / `LIN_CPUPROF`, `--race`, and `std.runtime.DumpTasks()`.

## Install

### One-Line Installer (Recommended)

Downloads the latest verified release (with SHA-256 check) into `~/.lin` and configures `PATH` automatically:

**Linux, macOS, WSL or Git Bash on Windows**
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

Git Bash, MSYS2 and Nushell use the Windows installer. WSL uses the Linux build. Reopen your terminal and run `lin version`.

### Manual Download

Or download a prebuilt archive directly from [GitHub Releases](https://github.com/linlang-dev/lin/releases/latest):

- **Windows x86_64 / ARM64**: `lin-<ver>-windows-x86_64.zip` / `lin-<ver>-windows-aarch64.zip`
- **Linux x86_64 / ARM64 / RISC-V 64 / LoongArch64**: `lin-<ver>-linux-<arch>.tar.gz`
- **macOS ARM64**: `lin-<ver>-macos-aarch64.tar.gz`
- **VS Code Extension**: `lin-<ver>-vscode.vsix`

Verify your installation:

```bash
lin --version
lin targets
lin run hello.lin
```

## Building from Source

Lin bootstraps directly from a SHA-256 verified official native Release binary (cached in `.lin/bootstrap/`, with `LIN_STAGE0` override for offline builds) using [`just`](https://github.com/casey/just):

```bash
just build        # Build .lin/bin/lin using verified stage0 native compiler
just test         # Run fast parallel + cached tests (e.g. `just test std.path -v`)
just bench        # Run benchmarks
just docs         # Generate offline HTML API docs into site/docs/
just check        # Full CI gate: stage1 == stage2 bootstrap fixed-point + all stage2 tests
```

## Documentation

- Language Specification: [docs/spec.en.md](docs/spec.en.md) ([中文](docs/spec.md))
- Design Decisions & Rationale: [docs/decisions.md](docs/decisions.md)
- Roadmap & Milestones: [docs/roadmap.md](docs/roadmap.md)
- Compiler Architecture: [docs/architecture.md](docs/architecture.md)
- Ecosystem & Missing Packages: [awesome-lin](https://github.com/lin-community/awesome-lin)
- Contributing Guide: [CONTRIBUTING.md](CONTRIBUTING.md)
- Engineering Conventions: [AGENTS.md](AGENTS.md)

## License

Licensed under the [Apache License 2.0](LICENSE).
