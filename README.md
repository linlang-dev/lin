<div align="center">

<img src="site/assets/mascot.svg" alt="Lin Mascot" width="116" />

# Lin

**You set the rules. AI writes the code. Lin checks it.**

[![Release](https://img.shields.io/github/v/release/linlang-dev/lin?style=flat-square&color=007ACC)](https://github.com/linlang-dev/lin/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/linlang-dev/lin/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/linlang-dev/lin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)
![QQ Group](https://img.shields.io/badge/QQ_Group-344360090-29A8FF?style=flat-square)

[Website](https://linlang-dev.github.io/lin/?lang=en) · [Playground](https://linlang-dev.github.io/lin/?lang=en#playground) · [Tour](https://linlang-dev.github.io/lin/tour/?lang=en) · [Guide](https://linlang-dev.github.io/lin/guide/?lang=en) · [API docs](https://linlang-dev.github.io/lin/docs/?lang=en) · [Packages](https://linlang-dev.github.io/packages/) · [Releases](https://github.com/linlang-dev/lin/releases)

English | [简体中文](README.zh-CN.md)

</div>

**Lin** is a general-purpose native programming language with a self-hosted compiler and a built-in linker. One `lin` binary supports **29 build targets**, from desktop and server applications to mobile libraries, the web and bare-metal firmware. Native builds need no external C toolchain.

Lin’s built-in MCP server (`lin mcp`) lets an AI assistant inspect your project’s APIs, check code and run tests. You write the rules in a `.lins` file. When `lin spec` finds a counterexample, the assistant gets the input that triggered the failure.

[Build from source](#building-from-source) · [Compare the code before and after the fix](https://linlang-dev.github.io/lin/?lang=en#ai) · [Install the stable release](#install)

## Checking AI-generated code with a contract

A progress bar must stay between 0 and 100. An assistant writes a `Percent` function that leaves 42 unchanged and caps 120 at 100. **Both examples pass. What happens with a negative input?**

In `src/progress.lins`, the `policy` rules out unsafe operations, file access and networking. The experimental `lin spec` command checks that policy statically, then generates inputs from the `domain` and checks the results against `ensures`.

```lins
spec module .

policy {
	forbid unsafe, fs, net
}

fun Percent(x: I64) -> I64 {
	domain {
		x in -50..=150
	}
	ensures(y) {
		y >= 0 && y <= 100
	}
	examples {
		(42) => 42
		(120) => 100
	}
}
```

Running `lin spec verify --seed 42 --format json` reveals that **`Percent(-50)` returns `-50`**. The `lin_spec_verify` MCP tool reports the input, actual result and violated condition to the assistant. The fix is a lower-bound check.

```diff
 pub fun Percent(x: I64) -> I64 {
+    if x < 0 {
+        return 0
+    }
     if x > 100 {
         return 100
     }
     x
 }
```

With the same seed, **both examples and 500 generated trials pass**. The report still shows `lockedHashMatch` as `true`, confirming that the contract matches the lockfile.

<details>
<summary>Connect an AI assistant and reproduce the counterexample</summary>

After [installing Lin](#install), create a library. Keep the generated files.

```bash
lin init --lib progress
cd progress
```

Save the contract above as `src/progress.lins` and the initial implementation below as `src/progress.lin`.

```lin
pub fun Percent(x: I64) -> I64 {
	if x > 100 {
		return 100
	}
	x
}
```

Check the signature and static policy. Once you have reviewed the contract, record its hash in `.lins.lock` and run verification. The final command should fail with `SPEC007`.

```bash
lin spec check
lin spec lock
lin spec verify --seed 42 --format json
```

The JSON response includes this `counterexample` object.

```json
{
  "args": ["-50"],
  "actual": "-50",
  "violated": "ensures: ((__actual >= 0) && (__actual <= 100))"
}
```

Configure your MCP client to launch `lin mcp` over stdio in the `progress` directory. If your client uses `mcpServers`, merge in the `lin` entry below. Use the absolute path to the `lin` executable for `command` if the client cannot find it.

```json
{
  "mcpServers": {
    "lin": { "command": "lin", "args": ["mcp"] }
  }
}
```

Try this prompt in your assistant.

> Inspect the project with `lin_inspect`. Run `lin_spec_verify` with seed 42. Use the counterexample to fix only `src/progress.lin`. Leave the contract and lockfile unchanged. Verify again with the same seed. Run `lin_audit` and `lin_test`, then report the change and the results.

Lin reports `SPEC008` when the contract hash differs from the one in `.lins.lock`. Review both files together and update the lockfile only after approving a change to the rules. In CI, run `lin spec check` and `lin spec verify`.

</details>

<details>
<summary>Use the fix in a JSON program and build for Linux, Wasm and JavaScript</summary>

After the fix, add two files to the `progress` project. The compiler generates serialization code for `@serde.Serializable` so `std.json` can encode the struct directly. An assistant can look up the installed `std.json` API with `lin_llms`.

`src/model.lin`

```lin
import std.serde

@serde.Serializable
struct Progress {
	pub percent: I64
}
```

`src/main.lin`

```lin
import std.json

pub fun Main() -> I64 {
	let progress = Progress{ percent: Percent(120) }
	match json.Encode(progress) {
		.Ok(body) => Println(body)
		.Err(err) => {
			Println("Encoding failed: ${err}")
			return 1
		}
	}
	0
}
```

`lin run` prints `{"percent":100}` on the host. The three builds use the same source.

```bash
lin run
lin build --target aarch64-linux
lin build --target wasm32-wasi
lin build --target js
```

</details>

## Built-in tools

| Task | Tools |
| --- | --- |
| Give AI project context | `lin_llms` provides syntax and API references extracted from source. `lin_inspect` lists project types and functions. For an offline reference, run `lin doc --format llms -o llms.txt`. |
| Edit and build | Use `lin lsp` for editor support, `lin fmt` for formatting and `lin check` for type checking. Optimize builds with `--opt speed` or `--opt size`. |
| Review changes | Run `lin lint` to catch common defects and `lin fix --diff` to preview fixes. `lin audit` checks unsafe operations, external symbols and constraints such as `@audit.NoAlloc`. |
| Test behavior | `lin test` supports doc tests, snapshots, property tests and coverage. Use `lin fuzz` to explore edge cases and `--race`, `--memcheck` or `--ubsan` to diagnose runtime errors. |
| Manage packages | Share `lin.lock` across a workspace, declare development dependencies and features, and use private registries. `lin why` traces dependencies, `lin vendor` prepares offline builds and `lin semver-check` detects breaking API changes. |

[AI tools and contracts](https://linlang-dev.github.io/lin/guide/?lang=en#ai-tools) · [Testing and diagnostics](https://linlang-dev.github.io/lin/guide/?lang=en#testing-diagnostics) · [Package management](https://linlang-dev.github.io/lin/guide/?lang=en#cli-packages)

## What you can build

Lin uses value semantics by default, with generics, traits, exhaustive `match` and explicit error types (`T ! E`). Use `box` for explicit managed allocations and `@NoGc` to restrict allocations in critical functions. The compiler caches builds by module. Run `lin targets` to see the output format and runtime capabilities of each target.

| Use case | Capabilities and examples |
| --- | --- |
| Services and CLI tools | M:N tasks, `Channel`, `select` and concurrent GC. Linux builds produce static ELF binaries without libc by default. [HTTP server](examples/http_server) · [Static file server](examples/static_server) |
| Games and desktop apps | Compile natively for Windows, macOS and FreeBSD. With [hot updates](https://linlang-dev.github.io/lin/guide/?lang=en#hot-update-and-packages) enabled per package, `lin patch` emits `.lbc` patches for changed functions. The runtime verifies and loads them without a JIT. [Shared plugin](examples/shared_plugin) |
| Mobile and web | Build [shared application logic](examples/mobile_lib) for Android, OpenHarmony and iOS. WebAssembly and JavaScript ES modules support incremental GC. [Try Lin online](https://linlang-dev.github.io/lin/?lang=en#playground) |
| Systems and firmware | Use `@Extern` and `@Export` for C ABI interop. Build [UEFI applications](examples/uefi_hello) and [bare-metal firmware](examples/bare_riscv32) with `--bare`. |

## From core to Grove

- **[core](core)** supplies memory, atomic and hardware primitives. It runs on bare metal without an OS or a garbage collector.
- **[std](std)** ships with the compiler and provides cross-platform APIs for files, networking, HTTP, JSON, concurrency and testing.
- **[Grove](https://lin-community.github.io/grove/)** is a community-maintained extension library written in Lin. It ships independently of the compiler, with modules for dates, configuration, logging and web routing.

Add [Grove](https://github.com/lin-community/grove) from your project root, then use `import grove.datetime as dt` to work with dates.

```bash
lin add lin-community/grove
```

Remote packages require Git and curl. Commit `lin.lock` so others can restore dependencies with `lin fetch`. Find more libraries in the [package index](https://linlang-dev.github.io/packages/) and [Awesome Lin](https://github.com/lin-community/awesome-lin).

## Building from Source

Install [just](https://github.com/casey/just) and build the compiler from `main`. If you already have a checkout, run `just build` in the repository root.

```bash
git clone https://github.com/linlang-dev/lin.git
cd lin
just build
```

`just build` downloads and verifies the bootstrap compiler and caches it in `.lin/bootstrap/`. For offline builds, set `LIN_STAGE0` to a local bootstrap compiler.

From the repository root, prepend `.lin/bin` to `PATH` for the current shell.

- Bash / Zsh / Git Bash — `export PATH="$PWD/.lin/bin:$PATH"`
- PowerShell — `$env:Path = "$PWD\.lin\bin;$env:Path"`
- Nushell — `$env.PATH = ($env.PATH | prepend ($env.PWD | path join .lin bin))`

Switch to a directory outside the repository and run `lin version` and `lin spec --help` to confirm you are using the compiler you just built. If Windows and WSL share a checkout, use `lin.exe` explicitly in Git Bash, as in `lin.exe version`.

In the repository root, use `just test` for tests, `just bench` for benchmarks and `just docs` for offline API docs. `just check` compares the stage 1 and stage 2 compiler binaries and runs the full test suite with stage 2.

## Install

The installers put the latest stable release in `~/.lin`.

**Linux, macOS, WSL, Git Bash or MSYS2**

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

Git Bash, MSYS2 and Windows Nushell use the Windows installer. WSL uses the Linux build.

[GitHub Releases](https://github.com/linlang-dev/lin/releases/latest) offers prebuilt archives for Windows (x64, ARM64), Linux (x64, ARM64, RISC-V 64, LoongArch64) and macOS (Apple silicon), along with `SHA256SUMS.txt` and the VS Code extension.

Reopen your terminal to create and run your first project.

```bash
lin version
lin init world
cd world
lin run
lin test
```

## Documentation

- [Interactive tour](https://linlang-dev.github.io/lin/tour/?lang=en) · [User guide](https://linlang-dev.github.io/lin/guide/?lang=en) · [API docs](https://linlang-dev.github.io/lin/docs/?lang=en)
- [Language specification](docs/spec.en.md) ([中文](docs/spec.md)) · [Design decisions](docs/decisions.md) · [Known limitations](docs/caveats.md)
- [Compiler architecture](docs/architecture.md) · [Roadmap](docs/roadmap.md) · [Contributing](CONTRIBUTING.md) · [Engineering conventions](AGENTS.md)

## License

Licensed under the [Apache License 2.0](LICENSE).
