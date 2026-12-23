# Change Log

## 0.1.0

- `.lin` 语法高亮（含 `F16` / `I128` / `U128`、多行与原始字符串、内联 `asm`、嵌套块注释）、括号匹配、自动闭合与缩进规则
- 内置 `lin lsp` 客户端：实时语法/类型诊断（含 `Unnecessary` / `Deprecated` 标签与 `relatedInformation`）、悬停签名提示、跳转定义、查找引用、跨文件重命名、补全、文档大纲与格式化
- 自动定位 `lin` 可执行文件（`lin.executablePath` → `PATH` → `LIN_HOME/bin` / `~/.lin/bin` → 工作区 `.lin/bin`）并解析真实路径，避免经符号链接启动时找不到 `std`/`core`
- 新增 `Lin: Restart Language Server` 命令，修改 `lin.*` 配置后自动重启语言服务；启动失败仅提示一次
- 补齐插件市场元数据与扩展图标
