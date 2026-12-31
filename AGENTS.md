# Lin 工程协作约定

## 项目定位与红线

Lin 是一门**编译快、心智简洁、已完成自举的应用级语言**。详细规范见 [docs/spec.md](docs/spec.md)，阶段目标见 [docs/roadmap.md](docs/roadmap.md)，编译器架构见 [docs/architecture.md](docs/architecture.md)。

### 硬红线（禁止引入核心编译器）

- 禁止将泛型做成通用 CTFE indexer；禁止引入 `Type` 一等值、HKT、DT 或全功能 CTFE 解释器。
- 禁止引入 `class` 类继承与 `in`/`out` 协变逆变（泛型默认 100% Invariant）。
- 禁止引入 `own`/`co`/`share`/`weak` 多轨所有权、`from` 借用来源证明、静态/动态独占访问保护、原址部分析构、手动 Allocator Lease 或 RAII `Drop`。
- 编译器已完全自举并彻底移除 C17 后端：所有目标平台统一走零外部工具链的纯 Native 后端（PE64 / ELF64 / Mach-O 64 / WASM32 / RV32IM），冷启动自举通过官方 Release 二进制（`.lin/bootstrap/<ver>/`，支持 `LIN_STAGE0` 离线覆盖）完成，不同时维护多套内部 schema 版本。

### `core` / `std` 定位红线

- **`core/`（零 OS、零 GC、支持 `--bare` 裸机与 WASM）**：仅放硬件/内存/纯算法底层原语（如 `arch`/`atomic`/`bits`/`math`/`mem`/`mmio`/`simd`/`sync.SpinLock`），禁止引入任何 OS syscall、网络或堆分配依赖。
- **`std/`（应用级标准库）**：必须是生产级的跨平台抽象，**禁止**出现「忙等/自旋凑合」「卡死 M:N 协程工作线程」「表面零拷贝背后偷偷中转拷贝」「宽松静默吞错」等半成品实现；I/O 统一接入运行时 netpoller 与 `std.io.IoError`，解析器默认严格校验并返回 `Result`。`bare` 模式（`BuildTarget.IS_BARE == true` 或 `@file:Bare`）在编译器层直接禁止 `import std.*`（报 `SEM065`，应改用 `core.*`），因此 `std/` 无需添加 `!BuildTarget.IS_BARE` 门控。
- **边界克制**：不向 `std` 公共 API 泄露平台专属 C 结构体或单平台 syscall（如 `SockAddrIn`、`sendmmsg`），也不叠写同义冗余 API；高阶协议、领域库与平台特化封装留给 `std.ffi` 或社区包。
- **`@When(!BuildTarget.IS_BARE)` 边界**：仅用于双模第三方库、`core/`、`runtime/` 或双模测试中**唯一**依赖 GC 堆（无 FS/Net/Process/Threads 依赖）的代码（`std/` 免标），优先按 `*_gc.lin` 文件级 `@file:When(!BuildTarget.IS_BARE)` 拆分（零 GC 核心不加门控）；禁止冗余书写 `!BuildTarget.IS_BARE && BuildTarget.HAS_{FS,NET,PROCESS,THREADS}`（由 `just hygiene` 静态拦截，详见 `docs/spec.md` §11.3）。

### 新增 `@Extern` / OS Syscall 必检清单

在 `std/` 或 `runtime/` 新增外部系统调用前，必须逐项核对：

1. **阻塞判断与 GC STW 安全点**：`std/` 或用户代码中任何可能阻塞 OS 线程的外部调用（管道/文件/Socket I/O、进程等待、DNS 解析、轮询、休眠、锁等），必须显式标注 `@Extern("...", blocking: true)`（四端 `EmitBlockingWrappers` 支持 `<= 6` 参非变参、默认 ABI；超限须经运行时薄封装），防止线程停留在 `TH_RUNNING` 拖死后台 GC STW。`runtime/` 内部受编译器硬防火墙隔离，禁止依赖隐式阻塞包装，必须使用 `@Inline(false)` 配合 `GcCanEnterBlockingManual` + `LinNatGcCaptureAndCollect(CFunc.Of(GcEnterBlockingManualCb))` + `GcExitBlockingManual` 显式管理阻塞态并保持 `gTlsLockDepth == 0`。
2. **M:N 协程调度配合**：可阻塞操作优先接入异步 netpoller / 定时器；无法异步化时（如子进程管道读写、`waitpid`、`WaitForSingleObject`），必须在阻塞调用外层成对包裹 `lin_sched_enter_blocking()` / `lin_sched_exit_blocking()`（或 `std.runtime.Blocking`），移交当前 Worker 的 RunQ，防止饿死同进程协程或引发管道死锁。
3. **Linux 零 libc 同步**：新增 Unix `@Extern(..., lib: "c")` 符号时，必须同步在 `runtime/native/native_linux_sys.lin` 补齐 `x86_64` 与 asm-generic（`aarch64`/`riscv64`/`loongarch64`）两套纯 syscall 实现，并将符号加入 `compiler/backend/natcore/natcore_shared.lin` 的 `FindThirdPartyLinuxExtern` 白名单，避免 Linux 默认零 libc 静态产物静默退回动态 `libc.so.6`。
4. **Lin 侧 `PascalCase` 与私有前缀防撞名**：外部平台/C ABI 符号名统一写在 `@Extern("...")` 字符串参数中，Lin 侧函数名一律使用 `PascalCase`（严格匹配 `^[A-Z][A-Za-z0-9]*$`，禁止蛇形或下划线）；`std/` 平台文件中的非 `pub` 辅助函数须带模块前缀（如 `FsWin*`、`Proc*`），防止 `lin test std/<pkg>` 以根模块编译时与 `runtime/*.lin` 同名内部函数静默冲突。

## 日常命令

统一使用根目录 [justfile](justfile) 作为开发入口：

```bash
just test [args]  # 日常秒级测试（复用 .lin/bin/lin，并行 + 缓存，支持 `just test std`、`just test std.path.TestPathIsAbs -v`）
just build test   # 修改 compiler/ 后单次构建 .lin/bin/lin 并跑全量测试
just hygiene      # 静态卫生门禁：禁止硬编码本机/worktree 路径、非 PascalCase @Extern 与冗余 !IS_BARE && HAS_* 门控
just check-fast   # 日常迭代/前台快速门禁：hygiene + 增量 build + T0 快测（可追加定向包，~16s）
just check        # 异步后台/推远端终检与 CI 门禁：stage1 == stage2 自举不动点校验 + stage2 全量测试
just test-all     # 发版/合并前全平台分层矩阵（Win + WSL + JS + WASI + QEMU 三架构核心 E2E + 移动/多系统/裸机交叉构建）
just stage0       # 获取并校验官方 Release stage0 原生编译器（缓存于 .lin/bootstrap/，支持 LIN_STAGE0）
just build        # 使用 stage0 原生编译器单次构建 .lin/bin/lin（零 gcc / 外部 linker）
just bootstrap    # 校验 lin-stage1 == lin-stage2 二进制不动点
just release-check [ver]         # 校验版本单一真相源一致性与发布门禁
just release-prep <ver>          # 同步更新待打包版本号（预发布自动跳过 VS Code；site/site.js 延后至 release-post）
just release-post <dev> [stable] # 发版后切回 X.Y.Z-dev，正式版同步将 site/site.js 更新为已上线版本号
```

### 测试分层

| 层级 | 入口命令 | 覆盖范围 | 使用时机 |
| --- | --- | --- | --- |
| **日常开发** | `just test` / `just build test` | 当前宿主机增量/全量单测（带缓存） | 每次改代码后快速反馈 |
| **前台快速门禁** | `just check-fast [pkgs]` | `hygiene` + 增量 `build` + T0 快测 + 改动包定向单测（~16s） | 日常迭代与前台合入本地 `main` 放行 |
| **异步/推送终检** | `just check` | stage1 == stage2 自举不动点 + stage2 全量测试（配合 `LIN_SLOW_TESTS=1`、`--ubsan`/`--race`） | 异步后台校验与推远端/发版前兜底 |
| **Tier 1（主宿主机全量）** | `just test-all` | Win x86_64 全量 + WSL Linux x86_64 全量 + stage2 自举 + `wasm32-none` 编译器构建 | 涉及后端/运行时/跨平台改动与发版前 |
| **Tier 2（沙箱 VM 全量）** | `just test-all` | `js`（Node）全量 + `wasm32-wasi`（Node WASI）全量 | 同上 |
| **Tier 3（跨架构 QEMU 核心 E2E）** | `just test-all` | `aarch64-linux` / `riscv64-linux` / `loongarch64-linux` 自动经 `qemu-<arch>` 统一跑 `tests core/math core/simd core/mem core/bits std/sync std/strings std/json core/sort`（含全部 135 个纯静态核心语言 E2E；若存在 `/usr/<arch>-linux-gnu` sysroot 则追加 `std/ffi`）；Linux 宿主机下 `lin run/test --target <arch>-linux` 会自动探测 `PATH` 中的 `qemu-<arch>` 与 sysroot | 同上；若修改特定后端需深度排查，可手动跑 `lin test --target <arch>-linux --no-cache` 全量 |
| **Tier 4（无宿主机交叉构建）** | `just test-all` | `aarch64-android --shared`、`aarch64-ios --static`、`aarch64-ohos --shared`、`x86_64-freebsd`、`aarch64-macos`、`aarch64-windows`、`riscv32-none --bare`、`riscv64-none --bare`、`thumbv7em-none --bare` | 同上（真机运行由 GitHub Actions macOS/Linux/Windows runner 覆盖） |

- **双轨验证（方案 B）**：日常迭代 / 前台合入跑 `just check-fast`（`hygiene` + 增量 `build` + T0 快测，~16s）+ 改动包定向单测即可放行；完整 `just check`（含 `stage1 == stage2`、`LIN_SLOW_TESTS=1`、`--ubsan`/`--race`）走异步后台或推远端/发版前统一兜底。
- **固定 Worktree 与共享 CAS 缓存**：多代理并行开发优先复用固定常驻 `git worktree`（保留各自 `.lin/` 增量构建产物），并共享同一 `LIN_CACHE_DIR`（`.lmod`/`.lmir` 按内容哈希原子写盘，跨 worktree 复用安全，避免重复冷编）。
- **VS Code 扩展与 Windows 文件锁**：扩展默认调用全局 `PATH`（或 `$LIN_HOME/bin`）中的 `lin`，避免在 Windows 下被 `lin lsp` 锁死工作区 `.lin/bin/lin.exe` 导致 `just build` 触发 `BE004`；如需调试源码版 LSP，建议复制一份副本（如 `.lin/bin/lin-lsp.exe`）并在工作区 `.vscode/settings.json` 中将 `lin.executablePath` 指向该副本。

## 文档纪律

- 仓库只维护 5 份精简活文档：`docs/spec.md`（中文权威语言规范，镜像 `docs/spec.en.md`）、`docs/decisions.md`（一句话设计决策与否决记录）、`docs/caveats.md`（已知边界与低概率取舍，修完即删）、`docs/roadmap.md`、`docs/architecture.md`。
- `docs/roadmap.md` 只勾选 `[x]` / `[ ]` 与更新极简断点，**严禁按提交追加流水账、过程日记、命令输出或测试耗时**；过程细节由 Git 提交历史承担。
- 优先编写端到端 `.lin` 编译运行测试与精准诊断测试，避免脆弱的内部 IR 快照膨胀。

## 编码与提交规范

- 所有文本文件统一使用 **UTF-8（无 BOM）** 与 **LF（`\n`）** 换行，禁止 CRLF。
- **禁止硬编码本机路径**：源码与测试禁止出现本机绝对路径或 worktree 路径（如 `lin-wt/`、`D:/Lin/...`、`C:/Users/...`、`/mnt/...`、`/home/...`、`/Users/...`）；`compiler/` 下的 CLI E2E 测试统一调用 `compiler/cli/cli_test_helpers_test.lin` 中的 `TestLinExe()`（由 `just hygiene` / `just check` / `just test-all` 自动校验）。
- **同条件 `@When(...)` 必须聚合**：同一文件中有多个顶层声明共享相同 `@When(cond)` 条件时，统一合并为单个 `@When(cond) { ... }` 块，禁止在相邻声明上重复书写相同的单条 `@When(cond)` 注解。
- **多行字符串与原始字符串**：测试样例或源码中的多行代码/文本片段统一使用 Lin 的多行字符串 `"""..."""`（自动去公共缩进）；包含引号、反斜杠或 `${` 的内容优先使用原始字符串 `#"..."#` / `#"""..."""#`，禁止手写一长串 `\n\t...` 转义拼接（仅在显式测试转义序列、`\r\n` 或控制字符时例外）。
- 编译器诊断（`compiler/` 非测试文件）统一使用 **纯英文** 与分层诊断码（`error[CODE]: <message>` / `warning[CODE]: <message>`，前缀 `LEX`/`SYN`/`SEM`/`PKG`/`GEN`/`IR`/`BE`/`WARN`）；新增诊断测试优先断言诊断码而非自然语言文案。
- Git 提交使用 Conventional Commits 1.0.0 格式，描述使用中文，技术名称与标识符保留原文：

```text
<type>[可选 scope][可选 !]: <中文描述>
```

常用 type：`feat`、`fix`、`docs`、`refactor`、`test`、`build`、`perf`、`chore`。

## 版本与发布流程

> **AI 执行规范**：执行任何发版、预发布、补发或 Stage0 刷新操作前，**必须先完整阅读 [.github/RELEASE.md](.github/RELEASE.md)**。轨道 A（`beta` / `rc` 预发布）在用户明确下达发版指令且目标版本号无歧义时，可单次授权连续执行 A1–A6（中途不再反复停顿确认，仅在门禁/CI/校验失败时停止）；轨道 B / C / D 仍严格按文档中的 `STOP` 检查点逐项确认。

- 版本号遵循严格 SemVer 2.0.0：
  - 日常开发：`0.MINOR.0-dev`（确保 `lin version` 明确区分开发版与发布版）
  - 预发布公测：`0.MINOR.0-beta.1` → `beta.2`（功能预览，允许小幅 API 调整）
  - 冻结候选：`0.MINOR.0-rc.1` → `rc.2`（仅修缺陷、不加特性）
  - 正式发布：`0.MINOR.0`（重要特性/新后端/标准库扩充）或 `0.MINOR.PATCH`（纯缺陷修复与稳定性加固）
- 版本单一真相源为 `compiler/manifest/workspace.lin`（`LIN_VERSION`）与 `compiler/lin.toml`（`version`）；`editors/vscode/package.json` 仅在**正式版**于 `release-prep` 更新，官网 `site/site.js` 的 `release` 常量仅在**正式版 Draft Release 点击 Publish 后**由 `release-post` 更新（避免发布期间官网下载 404）。`justfile` 的 `bootstrap_ver` 指向独立快照仓库 `linlang-dev/bootstrap`，与编译器发版**解耦**（按需运行 `just bump-stage0` 升级）。
- **不可变 Tag 铁律**：已推送的发布 tag（含 `beta`/`rc`）严禁删除或 force-push 覆盖，发现问题一律递增版本号。
- **双轨发布自动化（`.github/workflows/release.yml` + `publish-vscode.yml` + `pages-on-release.yml` + `pages.yml`）**：
  - `preflight` 自动运行 `just release-check "$TAG"`，校验 tag 与源码版本完全一致；
  - 预发布 tag（含 `-`）自动添加 `--prerelease`（不覆盖 `latest`）；所有 tag 均通过 `actions/attest-build-provenance@v4` 签发 SLSA 构建来源证明（可用 `gh attestation verify` 验真），并先创建 **Draft Release**（重跑自动按 API ID 识别并更新已有 Draft，不重复创建）；
  - Publish 是唯一对外生效开关：稳定版由 `pages-on-release.yml` 在 `main` 上转发触发 `pages.yml`（满足 `github-pages` 环境分支保护规则并防回滚官网），同时触发 `publish-vscode.yml`（校验 `SHA256SUMS.txt` 后发布 Marketplace / Open VSX）；预发布版同样通过 `pages-on-release.yml` → `pages.yml` 更新官网预发布徽章/下载切换与 API/Spec 预发布下拉项（待正式版上线后自动退场），同时保持 `latest` 不变并跳过 `publish-vscode.yml`。
- **标准操作闭环**：
  1. **发版准备**：确认 `main` CI 与本地 `just test-all` 全绿、文档/规范/Changelog 核对完毕，运行 `just release-prep <ver>`，提交 `chore(release): 发布 <ver>` 并打 tag `<ver>`（预发布立即 `release-post <next-dev>`），推送触发 Release CI。
  2. **发布与验真**：按 `.github/release-notes-template.md`（正式版，须人工审核 Publish）或 `.github/prerelease-notes-template.md`（预发布版，单次授权后可直接补齐并发布 Pre-release）完成发布，并抽测 `lin toolchain install <ver>`（或指定 `LIN_VERSION=<ver>` 安装）与 `gh attestation verify`。
  3. **发版后收尾**：运行 `just release-post <next-dev> [<ver>]`（预发布后传 `0.x.0-dev`，正式版后传 `0.(x+1).0-dev <ver>` 同步更新 `site/site.js`），提交 `chore(release): ...`；如需刷新自举基线，再单独执行 `just bump-stage0`。
