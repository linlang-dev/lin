# Change Log

## 0.22.0

- 同步 Lin 0.22.0：支持 `.lins` 脚本语法高亮、格式化与内置 LSP 诊断/补全/跳转；扩展名称与显示名简化为 `lin` / `Lin`
- 同步编译器与 LSP 新能力：`alias` 与 `pub import`、`@Deprecated` 诊断标签（`WARN003`/`SEM079`）、`lin audit` / `lin fix` / `lin mcp`、`I128` / `U128` / `F16` 数值类型与 M12 网络/密码学/PGO 生态底座

## 0.21.3

- 同步 Lin 0.21.3：支持泛型类型参数静态 Trait 方法调用、内建容器条件 Trait 实现、泛型结构体泛型方法单态化，以及 `std.json` 流式 `Encoder`/`Decoder`

## 0.21.2

- 同步 Lin 0.21.2：修复 `#85`（ARM64/RV64/LA64 `fixed` 钉住存活与 `@NoGC` 多步分配 STW 临时根）、`#73` 浅克隆缓存 `--update-shallow`、`#88` 同包跨文件重复函数语义检查、`#89` `lin fmt` 结构体字段注释就地保留与 `#90` Unix `std.net` 原子 `errno` 捕获

## 0.21.1

- 同步 Lin 0.21.1 编译器与格式化工具（`lin fmt` 原始字符串/多行/行宽预算与多核并行格式化）、LSP 与文档统一忽略 `.` 与 `_` 开头文件/目录、隐藏内部 `__Lin*` 桥接符号

## 0.21.0

- 补齐 Phase 2 内联汇编 `asm(...) { ... }` 语法高亮（含 `var`/`out`、clobber、`.Pure`/`.NoReturn`、`${ident}` 占位符、伪指令、局部/命名标签、x86_64/ARM64/RISC-V/LoongArch64 寄存器与指令助记符）
- `.lin` 语法高亮（含 `F16` / `I128` / `U128`、多行与原始字符串、嵌套块注释）、括号匹配、自动闭合与缩进规则
- 内置 `lin lsp` 客户端：实时语法/类型诊断（含 `Unnecessary` / `Deprecated` 标签与 `relatedInformation`）、悬停签名提示、跳转定义、查找引用、跨文件重命名、补全、文档大纲与格式化
- 自动定位 `lin` 可执行文件（`lin.executablePath` → `PATH` → `LIN_HOME/bin` / `~/.lin/bin` → 工作区 `.lin/bin`）并解析真实路径，避免经符号链接启动时找不到 `std`/`core`
- 新增 `Lin: Restart Language Server` 命令，修改 `lin.*` 配置后自动重启语言服务；启动失败仅提示一次
- 补齐插件市场元数据与扩展图标
