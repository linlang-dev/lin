# Lin 工程协作约定

## 项目定位与红线

Lin 是一门**编译快、心智简洁、已完成自举的应用级语言**。详细规范见 [docs/spec.md](docs/spec.md)，阶段目标见 [docs/roadmap.md](docs/roadmap.md)，编译器架构见 [docs/architecture.md](docs/architecture.md)。

### 硬红线（禁止引入核心编译器）

- 禁止将泛型做成通用 CTFE indexer；禁止引入 `Type` 一等值、HKT、DT 或全功能 CTFE 解释器。
- 禁止引入 `class` 类继承与 `in`/`out` 协变逆变（泛型默认 100% Invariant）。
- 禁止引入 `own`/`co`/`share`/`weak` 多轨所有权、`from` 借用来源证明、静态/动态独占访问保护、原址部分析构、手动 Allocator Lease 或 RAII `Drop`。
- 编译器已完全自举并彻底移除 C17 后端：所有目标平台统一走零外部工具链的纯 Native 后端（PE64 / ELF64 / Mach-O 64 / WASM32 / RV32IM），冷启动自举通过官方 Release 二进制（`.lin/bootstrap/<ver>/`，支持 `LIN_STAGE0` 离线覆盖）完成，不同时维护多套内部 schema 版本。

## 日常命令

统一使用根目录 [justfile](justfile) 作为开发入口：

```bash
just test [args]  # 日常秒级测试（复用 .lin/bin/lin，并行 + 缓存，支持 `just test std`、`just test std.path.TestPathIsAbs -v`）
just build test   # 修改 compiler/ 后单次构建 .lin/bin/lin 并跑全量测试
just check        # 提交前终检与 CI 门禁：stage1 == stage2 真自举不动点校验 + stage2 全量测试
just stage0       # 获取并校验官方 Release stage0 原生编译器（缓存于 .lin/bootstrap/，支持 LIN_STAGE0）
just build        # 使用 stage0 原生编译器单次构建 .lin/bin/lin（零 gcc / 外部 linker）
just bootstrap    # 校验 lin-native-stage1 == lin-native-stage2 二进制不动点
```

## 文档纪律

- 仓库只维护 3 份精简活文档：`docs/spec.md`、`docs/roadmap.md`、`docs/architecture.md`。
- `docs/roadmap.md` 只勾选 `[x]` / `[ ]` 与更新极简断点，**严禁按提交追加流水账、过程日记、命令输出或测试耗时**；过程细节由 Git 提交历史承担。
- 优先编写端到端 `.lin` 编译运行测试与精准诊断测试，避免脆弱的内部 IR 快照膨胀。

## 编码与提交规范

- 所有文本文件统一使用 **UTF-8（无 BOM）** 与 **LF（`\n`）** 换行，禁止 CRLF。
- Git 提交使用 Conventional Commits 1.0.0 格式，描述使用中文，技术名称与标识符保留原文：

```text
<type>[可选 scope][可选 !]: <中文描述>
```

常用 type：`feat`、`fix`、`docs`、`refactor`、`test`、`build`、`perf`、`chore`。
