## Lin <VERSION>

> 一句话总结本次版本定位（例如：全链路多核并行编译、RISC-V 64 用户态支持与 7 平台正式发布）。
>
> One-line English summary of this release.

---

### 中文更新说明

#### 亮点速览
- **核心亮点 1**：简明描述与量化收益（如 `16.0s → 5.0s`）。
- **核心亮点 2**：简明描述。
- **核心亮点 3**：简明描述。

#### 破坏性变更
<!-- 无破坏性变更时省略本节 -->
- **`<标识符/语法>`**：变更内容与迁移方式。

#### 新特性与平台支持
<!-- 无新特性时省略本节 -->
- **<模块/目标>**：具体能力说明。

#### 性能优化
<!-- 无性能优化时省略本节 -->
- **<模块/阶段>**：优化机制与实测对比数据。

#### 缺陷修复与稳定性
<!-- 无缺陷修复时省略本节 -->
- **<模块/目标>**：修复的问题与触发场景。

#### 工具链与文档
<!-- 无相关变更时省略本节 -->
- **<官网 / CLI / IDE / 文档>**：具体更新。

---

### English Release Notes

#### Highlights
- **Highlight 1**: Concise description with concrete metrics.
- **Highlight 2**: Concise description.
- **Highlight 3**: Concise description.

#### Breaking Changes
<!-- Omit if none -->
- **`<identifier/syntax>`**: What changed and how to migrate.

#### New Features & Targets
<!-- Omit if none -->
- **<module/target>**: Description of the new capability.

#### Performance
<!-- Omit if none -->
- **<module/phase>**: Optimization summary with before/after benchmarks.

#### Bug Fixes & Stability
<!-- Omit if none -->
- **<module/target>**: Fixed issue and root cause.

#### Tooling & Docs
<!-- Omit if none -->
- **<Site / CLI / IDE / Docs>**: Summary of updates.

---

### 发布产物 / Release Artifacts

| 平台 / Platform | 产物 / Archive | 说明 / Notes |
|---|---|---|
| Windows x86_64 | `lin-<VERSION>-windows-x86_64.zip` | 原生 PE64 编译器 + `core`/`std`/`runtime` + `.vsix` |
| Windows ARM64 | `lin-<VERSION>-windows-aarch64.zip` | 原生 ARM64 PE64 编译器（`windows-11-arm` 自举验证） |
| Linux x86_64 | `lin-<VERSION>-linux-x86_64.tar.gz` | 零 libc 静态 ELF64 编译器 |
| Linux ARM64 | `lin-<VERSION>-linux-aarch64.tar.gz` | 零 libc 静态 ARM64 ELF64 编译器 |
| Linux RISC-V 64 | `lin-<VERSION>-linux-riscv64.tar.gz` | 零 libc 静态 RV64 ELF64 编译器 |
| Linux LoongArch64 | `lin-<VERSION>-linux-loongarch64.tar.gz` | 零 libc 静态 LoongArch64 ELF64 编译器 |
| macOS ARM64 | `lin-<VERSION>-macos-aarch64.tar.gz` | 原生 Apple Silicon Mach-O 64 编译器 |
| VS Code 插件 | `lin-<VERSION>-vscode.vsix` | 语法高亮、LSP 与调试集成 |
| 校验和 | `SHA256SUMS.txt` | 全部产物 SHA-256 校验文件 |

### 构建来源验证 / Artifact Attestation

使用 GitHub CLI 验证任意产物均由本仓库官方 Release 工作流构建（基于 Sigstore / SLSA Provenance）：

```bash
gh attestation verify lin-<VERSION>-<platform>.<ext> --repo linlang-dev/lin
```

**完整变更记录 / Full Changelog**: https://github.com/linlang-dev/lin/compare/<PREV_VERSION>...<VERSION>
