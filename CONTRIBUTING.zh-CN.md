# 参与贡献 Lin

[English](CONTRIBUTING.md) | 简体中文

感谢你关注并参与 **Lin** 的开发与生态建设！

## 去哪里贡献

为了让各类 Issue 保持聚焦、易于检索，贡献内容按职责拆分在三个仓库：

| 仓库 | 负责范围 |
| :--- | :--- |
| [`linlang-dev/lin`](https://github.com/linlang-dev/lin) | 编译器、运行时、`core` / `std` 标准库、CLI 工具链（`lin build`/`test`/`lsp` 等）、核心文档与语言 Bug。 |
| [`lin-community/awesome-lin`](https://github.com/lin-community/awesome-lin) | 精选生态清单、*生态就绪度（Are We Ready Yet?）* 总览、**缺失包/工具提案**与任务认领。 |
| [`linlang-dev/lin-index`](https://github.com/linlang-dev/lin-index) | 官方静态包索引（驱动 `lin search`、`lin add`、`lin publish`）。 |

## `std` 与第三方包的边界

在提议或编写一个库之前，请先确认它更适合放在哪里：

- **适合放入 `core` / `std`**：OS 与运行时原语、核心数据结构、并发机制，以及绝大多数程序都会依赖的基础通用能力（例如 `std.fs`、`std.net`、`std.http`、`std.json`、`std.sync`、`std.time`、`std.hash`、`std.encoding`、`std.ffi`、`std.testing`）。
- **适合做成第三方包（`lin-index`）**：更高层的格式解析、协议客户端、数据库驱动、Web 路由/框架、CLI 辅助工具、引擎绑定及领域专用库（例如 `toml`、`yaml`、`dotenv`、`csv`、`regex`、`jwt`、`sqlite`、`postgres`、`redis`、`protobuf`、Godot/SDL 绑定等）。

**非常鼓励优先以第三方包形式发布**：即使某些能力未来有机会进入 `std`，一个真实可用的社区包也能先验证 API 设计，并立刻帮到其他用户。

## 本仓库改动快速上手

1. 使用 [`just`](https://github.com/casey/just) 构建与测试：
   ```bash
   just build        # 使用已校验的 stage0 原生编译器构建 .lin/bin/lin
   just test         # 日常秒级并行 + 缓存测试（例如 `just test std.path -v`）
   just check        # 提交前终检与 CI 门禁：stage1 == stage2 自举不动点 + stage2 全量测试
   ```
2. 请遵守 [AGENTS.md](AGENTS.md) 中的工程协作约定（UTF-8 无 BOM、LF 换行、Conventional Commits 中文提交规范，以及核心编译器设计红线）。
3. 保持 PR 聚焦；涉及编译器或 `std` 的改动，请补充端到端 `.lin` 编译运行测试或诊断测试。
