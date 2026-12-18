# Change Log

## 0.1.0

- 语法高亮、括号匹配、自动闭合、注释快捷键与缩进规则
- 内置 `lin lsp` 客户端：诊断、悬停、跳转定义、查找引用、重命名、补全、文档符号、格式化
- 自动查找 `lin` 可执行文件：`lin.executablePath`、工作区 `.lin/bin/lin`、一级子目录（如 `lin-community/lin`）、上级目录、`~/.lin/bin/lin`、`PATH`
- 将可执行文件解析为真实路径，修复经符号链接启动时找不到 `std`/`core` 的问题
- 诊断级别按 LSP severity 映射，并支持 Unnecessary / Deprecated 标签
- 新增命令 `Lin: Restart Language Server`，修改 `lin.*` 配置后自动重启语言服务
- 启动失败时提示安装或配置 `lin.executablePath`，不再每次按键重复尝试启动
- 新增插件图标
