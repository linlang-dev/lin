<div align="center">

# Lin

**Reads like a script. Compiles in seconds. Runs as zero-dependency native code.**

[![Release](https://img.shields.io/github/v/release/mogud/lin?style=flat-square&color=7F52FF)](https://github.com/mogud/lin/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/mogud/lin/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/mogud/lin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)

[**Website & Playground**](https://mogud.github.io/lin/) · [**User Guide**](https://mogud.github.io/lin/guide/) · [**API Docs**](https://mogud.github.io/lin/docs/) · [**Releases**](https://github.com/mogud/lin/releases)

English | [简体中文](README.zh-CN.md)

</div>

---

**Lin** is a modern, self-hosted, application-level programming language built for fast native compilation, a clean mental model, and zero-toolchain cross-compilation.

Its compiler is written 100% in Lin and cross-compiles directly from memory — with **zero external `gcc`, `clang`, NDK, Xcode, or system linker** — to **17 targets** spanning Desktop/Server (**Windows**, **Linux** default zero-libc `statically linked`, **FreeBSD**, **macOS**), Mobile (**Android**, **OpenHarmony / OHOS**, **iOS** & Simulator), Web (**WASM32**), and Bare-Metal MCUs (**RISC-V 32/64**, **ARM Cortex-M**), emitting executables, shared libraries (`--shared`), and static libraries (`--static`).

## Quick Taste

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

## Key Features

- **Zero-External-Toolchain Full-Platform Cross-Compilation**: One `lin` binary cross-compiles from any host to **Windows / Linux (default zero-libc static ELF64!) / FreeBSD / macOS / Android (16KB aligned) / OHOS / iOS / WASM32 / RISC-V 32 & 64 / ARM Cortex-M**, outputting executables, shared libraries (`--shared` / `shared = true` → `.dll`/`.so`/`.dylib`), and static libraries (`--static` / `static = true` → `.a`/`.lib`).
- **Zero-libc Static Linux by Default (x86_64 & AArch64)**: On both `x86_64-linux` and `aarch64-linux`, even the full concurrent GC + M:N coroutine runtime talks directly to the Linux kernel via syscalls (`clone`, `futex`, `epoll`, `mmap`, `getdents64`) with **zero `libc.so.6` dependency** — runs anywhere from CentOS 7 to Alpine & `FROM scratch` (with `no_libc = true` / `--no-libc` as a strict CI gate).
- **Clean Value Semantics + Concurrent GC**: Small structs copy by value on the stack; opt into heap allocation explicitly with `box`. Backed by a concurrent tri-color mark-sweep GC with precise stack maps and hybrid write barriers.
- **Ergonomic Type System**: Nullable `?T`, typed error flows `T ! E` with `try` / `?.` / `??`, exhaustive `match`, traits, declaration-site generics `[T]`, closures, and `defer`.
- **Structured M:N Concurrency**: Lightweight coroutines (`spawn -> Task[T]`), typed `Channel[T]` (`Sender` / `Receiver`), multi-way `select`, timers, and native async Netpoller (`IOCP` / `epoll` / `kqueue`).
- **Explicit Low-Level Escape Hatch & `bare` Mode**: `unsafe { ... }`, `@file:Unsafe` / `unsafe = true`, `RawPtr[T]` with `as` casts & pointer arithmetic, `pin`, `@NoGC` / `@file:NoGC`, `bare = true` / `--bare` no-runtime mode with `@PanicHandler`, `@Extern` / `@ReprC`, volatile ops, and the zero-OS `core` library (`core.math`, `core.mem`, `core.bits`, `core.fmt`).
- **Batteries-Included Toolchain**:
  - `lin build` / `lin run` — 128-bit content-addressed build cache & cross-compilation (`--target`)
  - `lin test` — parallel package runner, Go-style result cache `(cached)`, dot-path filtering (`lin test std.path.TestPathIsAbs`)
  - `lin bench` — multi-sample stats (`Median`, `+/-`, `B/op`, `allocs/op`), `b.Run` sub-benchmarks, `--save` / `--compare`
  - `lin doc` — offline HTML & Markdown API doc generator with global search & dark/light themes
  - `lin init` / `lin fetch` — project templates (`--bin`, `--lib`, `--bare`, `--shared`, `--static`), Git dependencies (`lin.lock`), and `owner/name` static package index ([`mogud/lin-index`](https://mogud.github.io/lin-index/))
  - **Batteries-Included `std` Library**: `std.cli` (`FlagSet`), `std.log` (`Logger`), `std.sync` (`Once`, `Lazy`, `WaitGroup`), `std.net` (`TcpListener`/`TcpStream`/`UdpSocket` + pure-Lin RFC 1035 DNS), `std.http` (HTTP/1.1 server & HTTP/HTTPS URL client), `std.json`, `std.encoding` (Hex/Base64/URL), `std.hash` (CRC32/FNV/SHA-256), `std.fs`, `std.path`, `std.time`, `std.rand`, `std.testing` (see [`examples/static_server`](examples/static_server))
  - **Diagnostics & Debugging**: Source-highlighted errors & warnings (`WARN001` / `WARN002`), PE64/ELF64/Mach-O DWARF v4 (`gdb` / `lldb` breakpoints, backtraces & local variables), `LIN_GCTRACE=1`, `LIN_HEAPPROF=<out.folded>`, `LIN_CPUPROF=<out.folded>`, `--race`, and `std.runtime.DumpTasks()`.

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
