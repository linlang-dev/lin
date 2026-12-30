<div align="center">

<img src="site/assets/mascot.svg" alt="Lin 吉祥物" width="116" />

# Lin

**你定契约，AI 写代码，Lin 负责验证。**

[![Release](https://img.shields.io/github/v/release/linlang-dev/lin?style=flat-square&color=007ACC)](https://github.com/linlang-dev/lin/releases/latest)
[![CI](https://img.shields.io/github/actions/workflow/status/linlang-dev/lin/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/linlang-dev/lin/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square)](LICENSE)
![QQ 交流群](https://img.shields.io/badge/QQ_%E4%BA%A4%E6%B5%81%E7%BE%A4-344360090-29A8FF?style=flat-square)

[官网](https://linlang-dev.github.io/lin/?lang=zh) · [在线运行](https://linlang-dev.github.io/lin/?lang=zh#playground) · [互动教程](https://linlang-dev.github.io/lin/tour/?lang=zh) · [用户手册](https://linlang-dev.github.io/lin/guide/?lang=zh) · [API 文档](https://linlang-dev.github.io/lin/docs/?lang=zh) · [包索引](https://linlang-dev.github.io/packages/) · [下载](https://github.com/linlang-dev/lin/releases)

[English](README.md) | 简体中文

</div>

**Lin** 是一门自举的通用原生编程语言。编译器用 Lin 编写，内置链接器，支持 **29 个编译目标**。用同一个 `lin` 就能构建桌面程序、后端服务、移动端库、Web 应用和裸机固件，无需另装 C 工具链。

通过内置的 `lin mcp`，AI 助手可以查阅当前版本的 API、检查代码、运行测试。你在 `.lins` 文件里写下规则，`lin spec` 验证实现，找到反例时把触发错误的输入返回给助手。

[从源码构建](#从源码构建) · [在浏览器里对比修复前后](https://linlang-dev.github.io/lin/?lang=zh#ai) · [安装稳定版](#下载安装)

## 用契约检查 AI 写的代码

进度条的显示值应在 0 到 100 之间。假设 AI 写的 `Percent` 能把 120 限制到 100，也能让 42 保持原值。**两个样例都通过了，输入负数会怎样？**

在 `src/progress.lins` 中用 `policy` 禁止不安全操作、文件访问和网络访问。实验性命令 `lin spec` 会静态检查这些限制，再根据 `domain` 生成输入，验证返回值是否满足 `ensures`。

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

运行 `lin spec verify --seed 42 --format json` 时，Lin 发现 **`Percent(-50)` 返回了 `-50`**。MCP 工具 `lin_spec_verify` 把输入、实际结果和违反的条件一起返回给助手。根据这条反例，助手只需补上下限检查。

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

用相同的种子复验，**两个手写样例和 500 次生成测试全部通过**。结果中的 `lockedHashMatch` 仍为 `true`，说明契约和锁文件一致。

<details>
<summary>接入 AI 助手并复现这个反例</summary>

[安装 Lin](#下载安装) 后创建一个库，保留模板生成的文件。

```bash
lin init --lib progress
cd progress
```

把上面的契约保存为 `src/progress.lins`，再把漏掉下限的实现保存为 `src/progress.lin`。

```lin
pub fun Percent(x: I64) -> I64 {
	if x > 100 {
		return 100
	}
	x
}
```

先检查签名和静态限制，确认契约后生成 `.lins.lock`，再运行验证。最后一条命令会按预期报告 `SPEC007`。

```bash
lin spec check
lin spec lock
lin spec verify --seed 42 --format json
```

返回的 JSON 中包含这个 `counterexample` 对象。

```json
{
  "args": ["-50"],
  "actual": "-50",
  "violated": "ensures: ((__actual >= 0) && (__actual <= 100))"
}
```

让支持 stdio 的 MCP 客户端在 `progress` 目录启动 `lin mcp`。如果客户端使用 `mcpServers` 配置，可以合并下面的 `lin` 条目。若客户端找不到 `lin`，请把 `command` 换成可执行文件的绝对路径。

```json
{
  "mcpServers": {
    "lin": { "command": "lin", "args": ["mcp"] }
  }
}
```

可以直接把这段任务交给助手。

> 先用 `lin_inspect` 查看项目，再用 `lin_spec_verify` 验证契约，种子设为 42。根据反例只修改 `src/progress.lin`，保留契约和锁文件。用相同的种子复验，再运行 `lin_audit` 和 `lin_test`，报告修复内容和检查结果。

`.lins.lock` 记录契约哈希。契约与锁文件不匹配时，Lin 会报告 `SPEC008`。评审时一起检查这两个文件，确认规则变更后再更新锁文件。CI 中只需运行 `lin spec check` 和 `lin spec verify`。

</details>

<details>
<summary>把修好的函数用在 JSON 程序里，编译到 Linux、Wasm 和 JavaScript</summary>

修复后，在 `progress` 项目中添加两个文件。编译器根据 `@serde.Serializable` 生成序列化代码，`std.json` 可以直接编码结构体。助手可用 `lin_llms` 查询 `std.json` 的实际接口。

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

`lin run` 在本机输出 `{"percent":100}`。下面三条构建命令使用同一份源码。

```bash
lin run
lin build --target aarch64-linux
lin build --target wasm32-wasi
lin build --target js
```

</details>

## 内置开发工具

| 开发任务 | 可以直接使用的工具 |
| --- | --- |
| 给 AI 提供上下文 | `lin_llms` 从源码提取语法和库接口，`lin_inspect` 列出项目的类型和函数。也可以用 `lin doc --format llms -o llms.txt` 导出离线参考。 |
| 编写与构建 | `lin lsp` 为编辑器提供补全和诊断，`lin fmt` 统一格式，`lin check` 检查类型。构建时用 `--opt speed` 或 `--opt size` 选择优化目标。 |
| 审查改动 | `lin lint` 查找常见缺陷，`lin fix --diff` 预览修复。`lin audit` 检查不安全操作、外部符号和 `@audit.NoAlloc` 等约束。 |
| 验证行为 | `lin test` 支持文档测试、快照、属性测试和覆盖率。用 `lin fuzz` 寻找边界输入，用 `--race`、`--memcheck` 和 `--ubsan` 排查运行时问题。 |
| 管理依赖 | 工作区共享 `lin.lock`，支持开发依赖、可选特性和私有源。`lin why` 追踪依赖来源，`lin vendor` 为离线构建准备依赖，`lin semver-check` 检查公共 API 的破坏性变更。 |

[AI 协作指南](https://linlang-dev.github.io/lin/guide/?lang=zh#ai-tools) · [测试与诊断](https://linlang-dev.github.io/lin/guide/?lang=zh#testing-diagnostics) · [包管理](https://linlang-dev.github.io/lin/guide/?lang=zh#cli-packages)

## 用 Lin 构建什么

Lin 默认使用值语义，支持泛型、trait、穷尽匹配和显式错误类型 `T ! E`。用 `box` 显式分配托管对象，用 `@NoGc` 限制关键函数的堆分配。编译器按模块缓存构建结果。运行 `lin targets` 查看各目标的产物格式和运行时能力。

| 场景 | 能力与示例 |
| --- | --- |
| 后端服务与命令行 | M:N 协程、`Channel`、`select` 和并发 GC。Linux 默认生成不依赖 libc 的静态 ELF。[HTTP 服务](examples/http_server) · [静态文件服务](examples/static_server) |
| 游戏与桌面应用 | Windows、macOS 和 FreeBSD 支持原生编译。按包开启[热更新](https://linlang-dev.github.io/lin/guide/?lang=zh#hot-update-and-packages)后，`lin patch` 可为改动的函数生成 `.lbc` 补丁，运行时校验并加载，无需 JIT。[动态库插件](examples/shared_plugin) |
| 移动端与 Web | 为 Android、OpenHarmony 和 iOS 构建[共享逻辑库](examples/mobile_lib)。WebAssembly 和 JavaScript ES 模块支持增量 GC。[在线运行](https://linlang-dev.github.io/lin/?lang=zh#playground) |
| 系统与固件 | 通过 `@Extern` 和 `@Export` 对接 C ABI。用 `--bare` 编写[UEFI 应用](examples/uefi_hello)和[裸机固件](examples/bare_riscv32)。 |

## 从 core 到 Grove

- **[core](core)** 提供内存、原子操作和硬件原语，不依赖操作系统或 GC，可直接用于裸机。
- **[std](std)** 随编译器发布，提供文件、网络、HTTP、JSON、并发和测试等跨平台接口。
- **[Grove](https://lin-community.github.io/grove/)** 是社区维护的纯 Lin 扩展库，独立于编译器发布。日期计算、配置加载、日志和 Web 路由等常用功能都可以按模块导入。

在项目根目录添加 [Grove](https://github.com/lin-community/grove)，就可以用 `import grove.datetime as dt` 导入日期时间模块。

```bash
lin add lin-community/grove
```

远端包需要 Git 和 curl。提交 `lin.lock` 后，其他人可用 `lin fetch` 恢复依赖。更多库见[包索引](https://linlang-dev.github.io/packages/)和 [Awesome Lin](https://github.com/lin-community/awesome-lin)。

## 从源码构建

安装 [just](https://github.com/casey/just)，然后构建 `main` 分支的编译器。已有仓库时，在根目录运行 `just build` 即可。

```bash
git clone https://github.com/linlang-dev/lin.git
cd lin
just build
```

`just build` 下载并校验引导编译器，缓存到 `.lin/bootstrap/`。离线构建时可用 `LIN_STAGE0` 指向本地引导编译器。

在仓库根目录按当前终端选择一条命令，将 `.lin/bin` 临时放到 `PATH` 的最前面。

- Bash / Zsh / Git Bash 使用 `export PATH="$PWD/.lin/bin:$PATH"`
- PowerShell 使用 `$env:Path = "$PWD\.lin\bin;$env:Path"`
- Nushell 使用 `$env.PATH = ($env.PATH | prepend ($env.PWD | path join .lin bin))`

切换到仓库外的工作目录，运行 `lin version` 和 `lin spec --help` 确认使用的是刚构建的编译器。如果 Windows 和 WSL 共用仓库，Git Bash 下请显式使用 `lin.exe`，例如 `lin.exe version`。

在仓库根目录运行 `just test` 执行测试，`just bench` 跑基准测试，`just docs` 生成离线文档。`just check` 会校验两阶段自举产物是否一致，并运行第二阶段编译器的全量测试。

## 下载安装

以下命令默认安装最新稳定版到 `~/.lin`。

**Linux、macOS、WSL、Git Bash 或 MSYS2**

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

Git Bash、MSYS2 和 Windows Nushell 调用 Windows 安装器，WSL 使用 Linux 版。

[GitHub Releases](https://github.com/linlang-dev/lin/releases/latest) 提供 Windows（x64、ARM64）、Linux（x64、ARM64、RISC-V 64、LoongArch64）和 macOS（Apple 芯片）的预编译包，以及 `SHA256SUMS.txt` 和 VS Code 扩展。

重新打开终端，创建并运行第一个项目。

```bash
lin version
lin init world
cd world
lin run
lin test
```

## 文档

- [互动教程](https://linlang-dev.github.io/lin/tour/?lang=zh) · [用户手册](https://linlang-dev.github.io/lin/guide/?lang=zh) · [API 文档](https://linlang-dev.github.io/lin/docs/?lang=zh)
- [语言规范](docs/spec.md)（[English](docs/spec.en.md)） · [设计决策](docs/decisions.md) · [已知限制](docs/caveats.md)
- [编译器架构](docs/architecture.md) · [路线图](docs/roadmap.md) · [贡献指南](CONTRIBUTING.zh-CN.md) · [工程约定](AGENTS.md)

## 开源协议

本项目基于 [Apache License 2.0](LICENSE) 开源。
