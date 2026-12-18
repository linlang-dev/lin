# Lin Language for VS Code

[Lin](https://linlang-dev.github.io/lin/) 编程语言的官方 VS Code 插件。零外部 npm 依赖，基于编译器自带的 `lin lsp` 提供语言能力。

## 功能

- **语法高亮**：关键字、注解（`@Test` / `@Bench` / `@Serialize` 等）、内建类型、数字、字符串、字符转义、嵌套块注释
- **编辑辅助**：括号匹配与自动闭合、注释快捷键、缩进规则
- **诊断**：打开或编辑 `.lin` 文件时实时显示语法/类型错误与警告，`@When` 未激活代码段灰显
- **悬停（Hover）**：查看函数签名与文档
- **跳转定义（Go to Definition）**：跨文件跳转到符号定义，包括 `std` 标准库与依赖包
- **查找引用（Find All References）**
- **重命名（Rename Symbol）**：跨文件重命名标识符
- **补全（Completion）**：输入 `.` 后补全模块/类型成员
- **文档大纲（Outline）**：`fun` / `struct` / `enum` / `trait` / `type` 符号列表
- **格式化（Format Document / Format on Save）**：调用 `lin lsp` 格式化
- **命令面板**：
  - `Lin: Format Document`
  - `Lin: Run Workspace Tests`：在当前工作区终端运行 `lin test`
  - `Lin: Restart Language Server`

## 安装

在扩展市场搜索 **Lin Language** 安装，或从 [GitHub Releases](https://github.com/linlang-dev/lin/releases/latest) 下载 `lin-<version>-vscode.vsix` 后执行：

```bash
code --install-extension lin-<version>-vscode.vsix
```

### 前置条件：`lin` 编译器

插件通过 `lin lsp` 启动语言服务。可执行文件按以下顺序查找：

1. 配置项 `lin.executablePath`
2. 工作区根目录的 `.lin/bin/lin(.exe)`
3. 工作区一级子目录的 `.lin/bin/lin(.exe)`（例如 `lin-community` 聚合工作区里的 `lin/`）
4. 工作区上级目录中 `lin/` 子目录的 `.lin/bin/lin(.exe)`
5. `~/.lin/bin/lin(.exe)`（官方安装脚本的默认位置）
6. `PATH` 中的 `lin`

没有 `lin` 二进制时可以从 [Releases](https://github.com/linlang-dev/lin/releases/latest) 下载，或在源码仓库执行 `just build` 生成 `.lin/bin/lin`。修改配置后会重新启动语言服务；也可以执行 `Lin: Restart Language Server`。

## 配置项

| 配置 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `lin.executablePath` | `""` | 自定义 `lin` 可执行文件路径；留空时按上面的顺序自动查找 |
| `lin.lsp.enable` | `true` | 是否启用 `lin lsp` 语言服务 |
| `lin.format.enable` | `true` | 是否启用文档格式化 |

## 调试（GDB / LLDB）

Lin 原生后端输出标准 DWARF v4 调试信息（PE64 / ELF64 / Mach-O `__DWARF`），可配合 `C/C++`（`cppdbg` / `gdb`）或 `CodeLLDB`（`lldb`）断点调试。

`.vscode/launch.json`：

```json
{
  "version": "0.2.0",
  "configurations": [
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

## 从源码开发

在 VS Code 中打开 `editors/vscode` 目录，按 `F5` 启动 Extension Development Host。

```bash
just package-vscode    # 打包 .vsix 到 .lin/bin/
just install-vscode    # 软链安装到本地扩展目录
just uninstall-vscode
```

## 许可证

Apache-2.0
