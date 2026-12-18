# Contributing to Lin

English | [简体中文](CONTRIBUTING.zh-CN.md)

Thanks for your interest in contributing to **Lin**!

## Where to Contribute

To keep issues focused and easy to browse, contributions are split across three repositories:

| Repository | Scope |
| :--- | :--- |
| [`linlang-dev/lin`](https://github.com/linlang-dev/lin) | Compiler, runtime, `core` / `std`, CLI (`lin build`/`test`/`lsp`/etc.), docs, and language bugs. |
| [`lin-community/awesome-lin`](https://github.com/lin-community/awesome-lin) | Curated ecosystem list, *Are We Ready Yet?* status, **wanted / missing package ideas**, and package claiming. |
| [`linlang-dev/lin-index`](https://github.com/linlang-dev/lin-index) | Official static package index (`lin search`, `lin add`, `lin publish`). |

## `std` vs. Third-Party Packages

Before proposing or writing a library, check where it belongs:

- **Belongs in `core` / `std`**: OS/runtime primitives, core data types, concurrency, and foundational cross-cutting utilities that most programs depend on (e.g., `std.fs`, `std.net`, `std.http`, `std.json`, `std.sync`, `std.time`, `std.hash`, `std.encoding`, `std.ffi`, `std.testing`).
- **Belongs as a third-party package (`lin-index`)**: Higher-level formats, protocol clients, database drivers, web routers/frameworks, CLI helpers, engine bindings, and domain-specific libraries (e.g., `toml`, `yaml`, `dotenv`, `csv`, `regex`, `jwt`, `sqlite`, `postgres`, `redis`, `protobuf`, Godot/SDL bindings).

Publishing a third-party package first is strongly encouraged — even if a capability later inspires a `std` addition, a real package proves the API and immediately unblocks users.

## Quick Start for Repository Changes

1. Build and test with [`just`](https://github.com/casey/just):
   ```bash
   just build        # Build .lin/bin/lin using the verified stage0 binary
   just test         # Run parallel + cached tests (e.g. `just test std.path -v`)
   just check        # Full CI gate: stage1 == stage2 fixed-point + full stage2 tests
   ```
2. Follow the repository conventions in [AGENTS.md](AGENTS.md) (UTF-8 without BOM, LF line endings, Conventional Commits, and hard compiler design boundaries).
3. Keep PRs focused and include end-to-end `.lin` tests or diagnostic tests for compiler/`std` changes.
