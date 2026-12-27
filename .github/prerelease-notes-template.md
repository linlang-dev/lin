## Lin <VERSION> (Prerelease)

> [!WARNING]
> 这是一个 **预发布版本（Prerelease）**，用于公测与回归验证，**不会覆盖 `latest`**，也不影响 `install.sh` / `install.ps1` / `lin self update` 的默认安装目标。
>
> This is a **prerelease** for preview and verification. It does **not** update `latest` or change the default target of `install.sh` / `install.ps1` / `lin self update`.

---

### 安装与试用 / How to Try

```bash
# Linux / macOS / WSL
curl -fsSL https://linlang-dev.github.io/lin/install.sh | LIN_VERSION=<VERSION> sh

# Windows (PowerShell)
$env:LIN_VERSION = "<VERSION>"; irm https://linlang-dev.github.io/lin/install.ps1 | iex

# Existing Lin installation / 已有 Lin 工具链切换
lin toolchain install <VERSION>
lin toolchain use <VERSION>
```

---

### 中文说明

#### 测试重点 / Focus Areas
- **重点 1**：说明本次预发布引入的核心变更与希望重点验证的场景。
- **重点 2**：说明。

#### 已知限制 / Known Limitations
- 列出当前已知问题、尚未冻结的 API 或待补全项。

---

### English Notes

#### Focus Areas
- **Focus 1**: Key changes and scenarios to validate in this prerelease.
- **Focus 2**: Summary.

#### Known Limitations
- Known issues, unstable APIs, or pending work.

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
| VS Code 插件 | `lin-<VERSION>-vscode.vsix` | 仅供本地手动安装测试（未推送至插件市场） |
| 校验和 | `SHA256SUMS.txt` | 全部产物 SHA-256 校验文件 |

### 构建来源验证 / Artifact Attestation

```bash
gh attestation verify lin-<VERSION>-<platform>.<ext> --repo linlang-dev/lin
```

**完整变更记录 / Full Changelog**: https://github.com/linlang-dev/lin/compare/<PREV_VERSION>...<VERSION>
