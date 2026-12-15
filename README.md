<div align="center">

<img src="site/assets/mascot.svg" alt="Lin Mascot" width="116" />

# Lin

**One clean language, across the entire native stack.**

[![Release](https://img.shields.io/github/v/release/mogud/lin?style=flat-square&color=007ACC)](https://github.com/mogud/lin/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/mogud/lin/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/mogud/lin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)
![QQ Group](https://img.shields.io/badge/QQ_Group-344360090-29A8FF?style=flat-square)

[**Website & Playground**](https://mogud.github.io/lin/) · [**User Guide**](https://mogud.github.io/lin/guide/) · [**API Docs**](https://mogud.github.io/lin/docs/) · [**Package Index**](https://mogud.github.io/lin-index/) · [**Releases**](https://github.com/mogud/lin/releases)

English | [简体中文](README.zh-CN.md)

</div>

---

**Lin** is a **general-purpose, full-stack native programming language** — fast to compile, ergonomic to write, and 100% self-hosted in Lin.

With **zero external `gcc`, `clang`, NDK, Xcode, or system linker**, a single `lin` binary cross-compiles directly from memory to **17 targets** as executables, shared libraries (`--shared`), and static libraries (`--static`) — spanning **hot-updatable game clients**, **high-concurrency zero-libc Linux backends**, **cross-platform mobile & Web shared libraries**, and opt-in **bare-metal embedded firmware**.

## Full-Stack Use Cases

| Domain | What Lin Brings | Typical Outputs |
| :--- | :--- | :--- |
| **Game Clients & Interactive Apps** | Full-speed native AOT + low-pause concurrent tri-color GC; opt into `--hot-update` per package to ship KB-sized zero-JIT `.lbc` bytecode patches via `lin patch` (App Store friendly, `std.hot.OnReload` UI hooks, `--watch` dev live reload) | `.exe` / `.dll` / `.so` / `.dylib` / `.a` + `.lbc` |
| **High-Concurrency Backends & Cloud** | Work-stealing M:N coroutines, fast `Channel`/`select`, native IOCP/epoll/kqueue netpoller, `std.http`/`std.net`/`std.json`/`std.log`/`std.cli`; both Linux x64 & ARM64 default to zero-libc static binaries ready for `FROM scratch` | Static ELF64 / PE64 / Mach-O |
| **Cross-Platform Mobile, Desktop & Web** | Zero NDK or Xcode — cross-compile from any host to 16KB-aligned Android `.so`, OpenHarmony, iOS/Simulator `.a`/`.dylib`, Windows/macOS/FreeBSD, and WASM32 so protocols & core logic stay 100% shared | 16KB `.so` / `__.SYMDEF` `.a` / `.wasm` |
| **Low-Level FFI & Bare-Metal Firmware** | Zero borrow-checker friction in everyday code; drop into `@NoGC`, `unsafe`, `pin`, `@Extern`, `@Embed`, and `bare = true` whenever you need deterministic hot paths, engine bindings, or MCU firmware | RISC-V 32/64 & ARM Cortex-M `.elf` / `.bin` / `.hex` / `.uf2` |

## Quick Taste

```lin
import std.http

@Serialize
struct Health {
	pub status: String
	pub version: String
}

fun Handle(req: http.Request) -> http.Response {
	match req.path {
		"/health" => http.Response.Json(Health{ status: "ok"; version: "0.8.0" }.ToJson())
		_ => http.Response.Ok("Hello from Lin!")
	}
}

pub fun Main() -> I64 {
	// Each connection runs on a lightweight M:N coroutine with concurrent GC
	match http.Serve("0.0.0.0", 8080, Handle) {
		.Ok(_) => 0
		.Err(e) => { Println("serve error: " + e); 1 }
	}
}
```

## Key Features

- **Zero-JIT Hybrid Hot Update (`--hot-update`)**: Zero overhead on normal builds; opt in per package via `hot_update = true` in `lin.toml`, build the baseline with `lin build --hot-update --emit-meta base.linmeta`, and generate ABI-verified, SHA-256-checked KB-sized `.lbc` delta patches with `lin patch --baseline base.linmeta -o fix.lbc`. Load or roll back live via `std.hot` (`LoadPatch` / `OnReload` / `RevertAll`) or C FFI, and use `lin run --hot-update --watch` for instant reload during development.
- **Value Semantics + Concurrent Tri-Color GC**: Small structs copy by value on the stack; opt into GC heap allocation explicitly with `box`. Backed by a concurrent tri-color mark-sweep GC with precise stack maps and hybrid write barriers — no borrow-checker friction.
- **Ergonomic Type System**: Nullable `?T`, typed error flows `T ! E` (`try` / `?.` / `??`), exhaustive `match`, traits & `dyn Trait`, declaration-site generics `[T]`, closures, reflection-free `@Serialize` codegen, and `defer`.
- **Fast M:N Coroutine Concurrency**: Lightweight coroutines (`spawn -> Task[T]`), high-throughput `Channel[T]` (`runnext` handoff + batch work-stealing), multi-way `select`, timers, and native async Netpoller (`IOCP` / `epoll` / `kqueue`).
- **Zero-Toolchain 17-Target Cross-Compilation**: One binary targets **Windows (x64/ARM64)**, **Linux (x64/ARM64 default zero-libc static ELF64 with `no_libc = true` CI gate)**, **FreeBSD (x64/ARM64)**, **macOS ARM64**, **Android (ARM64/x64, 16KB aligned)**, **OHOS**, **iOS & Simulator**, **WASM32**, **RISC-V 32 & 64**, and **ARM Cortex-M**.
- **Explicit Low-Level Escape Hatch & `bare` Mode**: `unsafe`, `@file:Unsafe`, `*T` (`Ptr[T]`), `pin`, `@NoGC`, `@Embed` (compile-time file/directory embedding + zero-GC `core.embed.FS`), thread-safe module-level `let` globals, `bare = true` / `--bare` (`--soft-float`, `--size-report`, `[memory]` Flash/RAM checks, `SHT_NOBITS` `.bss`, `@Interrupt`/`@Section`/`@Align`/`@PanicHandler`, `.elf`/`.bin`/`.hex`/`.uf2`), `@Extern` / `@ReprC`, and the zero-OS `core` library (`core.atomic`, `core.sync`, `core.buf`, `core.arch`, `core.mmio`, `core.fmt`, `core.embed`, `core.math`, `core.mem`, `core.bits`).
- **Batteries-Included Toolchain & `std` Library**:
  - `lin build` / `lin run` / `lin patch` — 128-bit content-addressed build cache, 17-target cross-builds & hot-patch tooling
  - `lin test` / `lin bench` — parallel + cached test runner `(cached)`, multi-sample benchmarks (`Median`, `B/op`, `allocs/op`, `--save` / `--compare`)
  - `lin init` / `lin fetch` — project templates (`--bin`, `--lib`, `--bare`, `--shared`, `--static`), `lin.lock` locking & `owner/name` static package index ([`mogud/lin-index`](https://mogud.github.io/lin-index/))
  - `lin doc` / `lin fmt` / `lin gen` / `lin lsp` — offline HTML/Markdown API docs, formatter, codegen & built-in LSP (with VS Code extension)
  - **Batteries-Included `std`**: `std.hot`, `std.http`, `std.net` (TCP/UDP + pure-Lin DNS), `std.cli`, `std.log`, `std.sync` (`Once`, `Lazy`, `WaitGroup`), `std.json`, `std.encoding`, `std.hash`, `std.fs`, `std.path`, `std.time`, `std.rand`, `std.testing` (see [`examples/static_server`](examples/static_server))
  - **Diagnostics & Debugging**: Source-highlighted errors & warnings, PE64/ELF64/Mach-O DWARF v4 (`gdb` / `lldb`), `LIN_GCTRACE=1`, `LIN_HEAPPROF` / `LIN_CPUPROF`, `--race`, and `std.runtime.DumpTasks()`.

## Install

Download a prebuilt archive for your platform from [GitHub Releases](https://github.com/mogud/lin/releases/latest):

- **Windows x86_64**: `lin-<ver>-windows-x86_64.zip`
- **Linux x86_64**: `lin-<ver>-linux-x86_64.tar.gz`
- **macOS ARM64**: `lin-<ver>-macos-aarch64.tar.gz`
- **VS Code Extension**: `lin-<ver>-vscode.vsix`

Extract the archive, add `bin/` to your `PATH`, and run:

```bash
lin --version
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

- Language Specification & Boundaries: [docs/spec.md](docs/spec.md)
- Roadmap & Milestones: [docs/roadmap.md](docs/roadmap.md)
- Compiler Architecture: [docs/architecture.md](docs/architecture.md)
- Contributor Guidelines: [AGENTS.md](AGENTS.md)

## License

Licensed under the [Apache License 2.0](LICENSE).
