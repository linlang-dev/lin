# Lin Language for VS Code

[Lin](https://linlang-dev.github.io/lin/) 编程语言的官方 VS Code 扩展（零外部 npm 依赖），基于编译器自带的 `lin lsp` 提供语言服务。

## 功能

- **语法高亮**：关键字、注解（`@Test` / `@Bench` / `@Serialize` 等）、内建类型（含 `F16` / `I128` / `U128`）、数字/字符串/字符转义、内联 `asm`、嵌套块注释
- **编辑辅助**：括号匹配与自动闭合、注释快捷键、缩进规则
- **实时诊断**：打开或编辑 `.lin` 文件时实时提示语法/类型诊断，支持 `@When` 未激活代码段灰显（`Unnecessary`）与弃用标记（`Deprecated`）
- **悬停（Hover）**：查看函数/类型签名与文档注释
- **跳转定义（Go to Definition）**：跨文件跳转至符号定义（含 `core` / `std` 与依赖包）
- **查找引用（Find All References）**
- **重命名（Rename Symbol）**：跨文件安全重命名标识符（支持 `prepareRename`）
- **补全（Completion）**：输入 `.` 后补全模块/类型成员
- **文档大纲（Outline）**：`fun` / `struct` / `enum` / `trait` / `alias` 符号树
- **格式化（Format Document / Format on Save）**：通过 `lin lsp` 格式化代码
- **命令面板**：
  - `Lin: Format Document`
  - `Lin: Run Workspace Tests`：在工作区终端运行 `lin test`
  - `Lin: Restart Language Server`：重启 `lin lsp` 语言服务

## 安装与使用

### 方式一：安装 `.vsix` 扩展包（推荐发行版用户）

在扩展市场搜索 **Lin Language** 安装，或从 [GitHub Releases](https://github.com/linlang-dev/lin/releases/latest) 下载 `lin-<version>-vscode.vsix`（亦包含于发行压缩包 `editors/` 目录内），执行：

```bash
code --install-extension lin-<version>-vscode.vsix
```

### 方式二：源码仓库一键打包并安装

在仓库根目录执行（自动打包 `.vsix` 并调用 `code --install-extension --force` 注册）：

```bash
just install-vscode
```

如需安装到其他基于 VS Code 的编辑器（如 Cursor / VS Code Insiders），传入对应 CLI 名称即可：

```bash
just install-vscode cursor
```

仅打包 `.vsix`（输出至 `.lin/bin/`）或卸载扩展：

```bash
just package-vscode
just uninstall-vscode
```

### 前置条件：`lin` 编译器查找顺序

插件启动 `lin lsp` 时按以下顺序定位可执行文件（自动解析符号链接真实路径，确保正确定位 `core` / `std`）：

1. 配置项 `lin.executablePath`
2. `PATH` 中的 `lin`
3. `$LIN_HOME/bin/lin(.exe)` 或 `~/.lin/bin/lin(.exe)`（官方安装脚本默认位置）
4. 当前工作区（或一级子目录 / 上级 `lin/` 目录）中的 `.lin/bin/lin(.exe)`

修改 `lin.*` 配置后会自动重启语言服务，也可随时执行 `Lin: Restart Language Server`。

## 配置项

| 配置 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `lin.executablePath` | `""` | 自定义 `lin` 可执行文件路径；留空时按上述顺序自动查找 |
| `lin.lsp.enable` | `true` | 是否启用内置 `lin lsp` 语言服务 |
| `lin.format.enable` | `true` | 是否启用文档格式化 |

## 原生 DWARF 调试（GDB / LLDB）

Lin 原生后端直接输出标准 DWARF v4 调试信息（PE64 / ELF64 / Mach-O `__DWARF`），包含源码行号、函数符号与局部变量/参数位置，可直接在 VS Code 中配合 `C/C++`（`cppdbg` / `gdb`）或 `CodeLLDB`（`lldb`）断点调试。

`.vscode/launch.json`：

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug Lin (GDB - Windows)",
      "type": "cppdbg",
      "request": "launch",
      "program": "${workspaceFolder}/app.exe",
      "cwd": "${workspaceFolder}",
      "MIMode": "gdb",
      "preLaunchTask": "lin: build"
    },
    {
      "name": "Debug Lin (CodeLLDB - macOS / Linux)",
      "type": "lldb",
      "request": "launch",
      "program": "${workspaceFolder}/app",
      "cwd": "${workspaceFolder}",
      "preLaunchTask": "lin: build"
    }
  ]
}
```

`.vscode/tasks.json`：

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "lin: build",
      "type": "shell",
      "command": "lin build . -o app"
    }
  ]
}
```

## 扩展开发调试

在 VS Code 中打开 `editors/vscode` 目录，按 `F5` 启动 Extension Development Host。

## 许可证

Apache-2.0
