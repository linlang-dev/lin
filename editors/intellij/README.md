# Lin for IntelliJ-based IDEs

[Lin](https://linlang-dev.github.io/lin/) 编程语言的 JetBrains IDE 插件（IntelliJ IDEA、GoLand、PyCharm、WebStorm、CLion、RustRover 等 2025.3+）。

插件只做一层薄壳：语法高亮复用 VS Code 插件的 TextMate 语法（`editors/vscode/syntaxes/lin.tmLanguage.json`），语言能力全部来自编译器内置的 `lin lsp`，通过 [LSP4IJ](https://plugins.jetbrains.com/plugin/23257-lsp4ij) 接入。安装本插件时 IDE 会自动安装 LSP4IJ。

## 功能

- `.lin` 语法高亮、括号匹配
- 诊断（错误/警告波浪线，`@When` 未激活段灰显）
- 悬停文档、跳转定义、查找用法、重命名、补全（`.` 触发）、结构视图、格式化（Reformat Code）
- 自动查找 `lin` 可执行文件，可在 **Settings | Tools | Lin** 自定义路径

## `lin` 可执行文件查找顺序

1. **Settings | Tools | Lin** 中配置的路径
2. 项目根目录 `.lin/bin/lin(.exe)`
3. 项目根目录一级子目录的 `.lin/bin/lin(.exe)`（例如 `lin-community` 聚合工作区里的 `lin/`）
4. 项目上级目录中 `lin/` 子目录的 `.lin/bin/lin(.exe)`
5. `~/.lin/bin/lin(.exe)`（官方安装脚本默认位置）
6. `PATH` 中的 `lin`

修改路径后，在 **LSP Consoles** 工具窗口中重启 `Lin Language Server` 即可生效。

## 开发

需要 JDK 17+（Gradle 会自动下载 JDK 21 工具链）。

```bash
cd editors/intellij
./gradlew runIde        # 启动带插件的沙盒 IDE
./gradlew buildPlugin   # 产物：build/distributions/Lin-<version>.zip
./gradlew verifyPlugin  # 运行 JetBrains Plugin Verifier
```

或在仓库根目录执行 `just package-intellij`。

TextMate 语法以 `editors/vscode/syntaxes/lin.tmLanguage.json` 为唯一来源，构建时自动复制，不要直接修改 `src/main/resources/textmate/lin/syntaxes/`。

## 发布

Release CI 在推送版本 tag 时执行 `./gradlew publishPlugin`，需要以下 GitHub Secrets：

- `JETBRAINS_PUBLISH_TOKEN`：JetBrains Marketplace 的 Permanent Token
- `JETBRAINS_CERTIFICATE_CHAIN`、`JETBRAINS_PRIVATE_KEY`、`JETBRAINS_PRIVATE_KEY_PASSWORD`：插件签名证书

首个版本需要先在 [JetBrains Marketplace](https://plugins.jetbrains.com/plugin/add) 手动上传 `build/distributions/Lin-<version>.zip` 创建插件条目。
