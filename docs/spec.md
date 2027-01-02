# Lin 语言规范

> **状态**：草稿（Lin `0.23` 系列）· **权威版本**：中文（本文件）· **英文镜像**：[spec.en.md](spec.en.md)
>
> **相关文档**：[设计决策与否决记录](decisions.md) · [编译器架构](architecture.md) · [路线图](roadmap.md)

本规范定义 Lin 源文件的词法、文法、静态语义和执行规则。第 2 至 8 章覆盖从词素到控制流的语言规则，第 9 至 12 章规定并发、底层操作、编译期配置和运行时边界。附录 A 汇总文法，附录 B 索引诊断码，附录 C 描述 Lin Spec 的程序规约与验证规则。普通 Lin 程序无需 `.lins` 文件。

---

## 1. 概述与记法

### 1.1 语言定位与核心模型

Lin 的静态类型检查结合局部类型推导、按值传递与显式引用。以下三个方面决定程序的检查方式。

- **内存模型**：默认采用值类型（`struct` / `enum` / `Array[T, N]`）与追踪式 GC 托管引用（`^T`）相结合；非内存资源通过 `defer` 显式释放；底层场景通过 `unsafe`、非托管裸指针 `*T`、`fixed`、`@NoGc` 与 `bare` 无运行时模式隔离。
- **泛型与多态**：采用 100% 不变（Invariant）的声明式泛型 `[T]`、`trait` 约束与 `dyn Trait` 动态分派；泛型在声明处按约束单次类型检查。
- **编译期边界**：支持强类型注解（`@Attr`）、条件编译（`@When`）、编译期资源嵌入（`@Embed`）与独立子进程 Source Generator 代码生成。

### 1.2 规范性术语

- **必须（must） / 禁止（must not）**：强制规则；违反即构成编译期错误或未定义行为。
- **允许（may）**：可选行为。
- **未定义行为（UB）**：仅可能由 `unsafe` 代码或违反运行时前置条件触发，编译器不保证任何特定结果。
- **实现说明**记录参考编译器的行为。缓存布局、对象的实际地址、诊断文本和优化选择不能作为跨版本接口。示例省略的上下文由相邻条文给出。

### 1.3 EBNF 文法记法

本规范使用如下扩展巴科斯-诺尔范式（EBNF）描述文法（与 Go 语言规范记法相近，便于外部工具直接提取与对照）：

```ebnf
Production  = name "=" [ Expression ] "." .
Expression  = Term { "|" Term } .
Term        = Factor { Factor } .
Factor      = name | token [ "…" token ] | Group | Option | Repetition .
Group       = "(" Expression ")" .
Option      = "[" Expression "]" .
Repetition  = "{" Expression "}" .
```

- `name`：非终结符。
- `token`（写作 `"..."`）：终结符，表示按字面出现在源码中的字符序列（关键字、运算符、标点或单个字符）。
- `|`：择一（优先级最低）。
- `(...)`：分组；`[...]`：可选（0 或 1 次）；`{...}`：重复（0 或多次）。
- `(* ... *)`：文法注释。
- `…`：闭区间字符范围（如 `"0" … "9"`）。
- `sep`：表示语句/条目分隔符（见第 2.6 节）。

### 1.4 适用范围与编译上下文

源文件的含义取决于入口模块、目标、构建模式、激活的包功能和构建参数。先按这些输入确定参与编译的源文件、导入和声明，再检查名称、类型与可达调用。相同文件在测试构建与普通构建中可以暴露不同的声明。比较两次检查时必须同时给出这些输入。

本规范中的 `core` 与 `std` 路径指随工具链提供的库。对内建类型、语法降级和运行时有直接影响的接口在正文中列出。独立发布的社区库（包括 Grove）通过普通依赖和导入参与编译。

---

## 2. 源码表示与词法

### 2.1 源码编码与换行

- 源码文件使用 **UTF-8（无 BOM）** 编码，扩展名为 `.lin`。
- 换行符规范为 LF（`U+000A`）；词法器在行尾与多行字符串中会识别并归一化 CRLF（`\r\n`）。
- 空白字符包括空格（`0x20`）、水平制表符（`0x09`）、回车符（`0x0D`）与换行符（`0x0A`）。除用于分隔词素和触发自动分隔（见第 2.6 节）外，空白字符将被忽略。

### 2.2 注释

Lin 支持四类注释：

- **行注释**：`//` 起至行尾（不含换行符）。
- **条目文档注释**：`///`（恰好三个斜杠，不含 `////`）起至行尾，绑定到紧随其后的声明、字段、变体或方法。
- **文件/模块文档注释**：`//!` 起至行尾，必须位于文件所有其他词法单元之前。
- **块注释**：`/*` 与 `*/` 之间，**支持嵌套**（如 `/* a /* b */ c */`）。

### 2.3 标识符

标识符用于命名模块、类型、Trait、函数、变量、字段、变体与标签：

```ebnf
ident       = ident_start { ident_cont } .
ident_start = "_" | "A" … "Z" | "a" … "z" | unicode_xid_start .
ident_cont  = ident_start | "0" … "9" | unicode_xid_continue .
```

非 ASCII 部分遵循 **Unicode UAX #31**（Unicode 15.0.0 的 `XID_Start` 与 `XID_Continue` 派生属性），拒绝非法 UTF-8、代理区码点、全角标点、零宽字符、双向控制符及 emoji；标识符按码点直接比较（不做 NFC/NFKC 规范化），区分大小写，且不得与保留关键字相同。

**转义标识符**：可使用反引号包裹合法标识符（如 `` `match` ``、`` `in` ``、`` `true` ``），以便在与保留关键字同名的场景（如 Protobuf / JSON / FFI 字段与参数）中直接使用。转义标识符在词法上产出普通 `ident`（值不含反引号），内部须满足相同的 ASCII / Unicode XID 规则，禁止为空、包含换行或空白，且禁止转义 `self`、`Self`、`_`（违者报 `LEX001`）。`lin fmt` 会为保留关键字自动补反引号，并移除普通标识符上多余的反引号。

### 2.4 关键字

**硬关键字（32 个）**在词法阶段即被识别，不能直接用作标识符。`is` 用于模式匹配，`as` 用于类型转换和导入别名。若字段或变量与关键字同名，须按第 2.3 节转义，例如 `` `is` ``、`` `as` ``。`self` 不可转义。

```text
as        asm       box       break     const     continue  def
defer     else      enum      fixed     for       fun       if
import    in        internal  is        let       match     panic
pub       recover   return    select    self      spawn     struct
trait     try       unsafe    var
```

**布尔字面量** `true`、`false` 各自产生布尔词素，不计入硬关键字。同名标识符也须转义。

**上下文关键字（词法上为 `ident`，仅在特定语法位置生效）**：

| 词素 | 生效位置 |
|---|---|
| `alias` | 顶层后接 `ident` 时的统一符号别名声明（覆盖类型、Trait、函数、常量与全局变量） |
| `where` | `trait`、`def`、`fun` 的泛型约束子句（禁止用于 `struct` / `enum`） |
| `dyn` | Trait 对象类型 `dyn Trait` |
| `file` | 文件级注解前缀 `@file:Attr` |
| `out` | 内嵌汇编中后接标识符的输出操作数，如 `asm(out x)` |
| `_` | 显式丢弃 `_ = expr`、`select` 默认分支、通配模式、序列模式忽略剩余 `..._`、`Array[T, _]` 推导长度 |

> `Self` 为保留类型名（词法上为 `ident`，专指外层 `trait`/`def` 的接收者类型，禁止用于声明 `struct`/`enum`/`trait`/`alias` 或泛型类型参数，违者报 `SEM060`）；`null`、`nil`、`none` 均**不是**关键字，为普通标识符。

### 2.5 运算符与标点

**标点（9 个）**：`(` `)` `{` `}` `[` `]` `,` `:` `@`

**分隔符（2 个）**：`;` 与触发自动分隔的 `\n`（见第 2.6 节）。

**运算符（42 个，按最长匹配原则切分）**：

- 三字符：`<<=` `>>=` `...` `..=`
- 二字符：`..` `=>` `==` `->` `-=` `!=` `<=` `<<` `<-` `>=` `>>` `&&` `||` `??` `?.` `?[` `+=` `*=` `/=` `%=` `&=` `|=` `^=`
- 一字符：`+` `-` `*` `/` `%` `=` `<` `>` `!` `&` `|` `^` `~` `.` `?`

注意 `?.` 与 `?[` 为单个运算符词素；`??` 在类型位置 `??T` 中会被解析器拆分为 `Optional(Optional(T))`。

`#` 仅可作为扩展字符串分隔符 `#"..."#`、`#"""..."""#` 或字节串 `b#"..."#` 的起始/结束标记，单独出现为词法错误。

### 2.6 分隔符与自动分隔规则

1. **自动分隔（ASI）**：当换行符 `\n` 紧跟在以下词素之后时，词法器插入一个逻辑分隔符 `sep`：
   - 标识符或任意字面量（整数、浮点、字符串/内插结束、字符、布尔、字节、字节串）；
   - 右定界符 `)`、`]`、`}`；
   - 关键字 `return`、`break`、`continue`、`self`。
2. **显式分号**：`;` 始终产生 `sep`。连续的 `sep` 会被合并去重。
3. **块与花括号条目列表**：
   - 所有 `{ ... }` 内的条目列表（具名 `struct` 字段、`enum` 变体、具名变体字段、`import { ... }`、匿名 `struct { ... }` 类型、`match` 分支、`select` 分支、结构体/变体字面量与模式）**必须使用换行或 `;` 分隔**，允许尾分隔符，**禁止使用 `,`**。
   - 代码块 `{ stmt ... }` 内的末尾表达式若**不带**显式 `;`，则作为该块的尾表达式值。
4. **圆括号与方括号列表**：所有 `(...)` 与 `[...]` 内统一使用 `,` 分隔，允许尾逗号。

**续行与分支边界**。解析表达式时，下一行以 `.` 或 `?.` 开头且起始列严格大于当前语句起始列时，可继续成员链。成员名或元组下标必须紧随其后。显式 `;` 会终止前一条语句。可识别为下一条模式分支的 `.Variant =>`、`.Variant if`、`.Variant |` 等不按成员链处理。`else` 必须与之前的 `}` 在同一行，换行会报告 `SYN014`。

```lin
fun Label(input: String) -> I64 {
    let n = input
        .Len()
    if n == 0 { 0 } else { n }
}
```

### 2.7 字面量

#### 2.7.1 整数字面量

```ebnf
int_lit     = ( dec_lit | bin_lit | oct_lit | hex_lit ) [ int_suffix ] .
dec_lit     = dec_digit { dec_digit | "_" } .
bin_lit     = "0b" bin_digits .
oct_lit     = "0o" oct_digits .
hex_lit     = "0x" hex_digits .
int_suffix  = "i8" | "i16" | "i32" | "i64" | "i128" | "isize"
            | "u8" | "u16" | "u32" | "u64" | "u128" | "usize" .
```

- 进制前缀**严格小写**（`0B`、`0O`、`0X` 为词法错误）。
- `0b` / `0o` / `0x` 后必须至少包含 1 位有效数字；`_` 可作为视觉分隔符出现于数字序列内并在求值时忽略。
- 十进制整数（无 `.` / `e` / `E`）允许附加 `f16` / `f32` / `f64` 后缀（如 `1f16`、`1f32`），此时提升为浮点字面量；非十进制整数不可附加浮点后缀。
- 无后缀整数字面量默认推导为 `I64`；在具有明确整数期望类型时按目标类型值域适配并进行编译期溢出校验。

> **实现说明**：词法器检查二进制和八进制字面量能否放入 `U128`。对十六进制和十进制文本，后续阶段再按目标类型检查范围，最大宽度为 128 位。

#### 2.7.2 浮点字面量

```ebnf
float_lit     = ( dec_float | hex_float ) [ float_suffix ] .
dec_float     = dec_lit "." dec_digits [ dec_exponent ]
              | dec_lit dec_exponent .
dec_exponent  = ( "e" | "E" ) [ "+" | "-" ] dec_digits .
hex_float     = "0x" hex_digits [ "." hex_digits ] bin_exponent .
bin_exponent  = ( "p" | "P" ) [ "+" | "-" ] dec_digits .
float_suffix  = "f16" | "f32" | "f64" .
```

- 小数点 `.` 后必须紧跟数字，因此 `1.` 切分为 `1` 与 `.`，`1..2` 切分为 `1`、`..`、`2`。
- 十六进制浮点若含 `.`，必须同时包含二进制指数 `p` / `P`（如 `0x1.8p-1`）。
- 无后缀浮点字面量默认推导为 `F64`。

#### 2.7.3 字符串字面量与内插

支持单行 `"..."` 与多行 `"""..."""`，两者均可在定界符外侧对称附加任意 `N >= 0` 个 `#` 构成扩展分隔符（如 `#"..."#`、`#"""..."""#`）：

- **单行字符串**：禁止包含未转义的 `\n` 或 `\r\n`。
- **多行字符串**：
  - 起始 `"""` 后必须紧跟 `\n` 或 `\r\n`。
  - 闭合 `"""`（及 `N` 个 `#`）必须独占一行（其前仅允许空格或制表符），闭合行前的换行符被剥离，内部 `\r\n` 归一化为 `\n`。
  - 闭合行的前导空白作为公共缩进前缀，从每个非空内容行开头剥离（不足则报错）；空白行仅输出 `\n`。
  - 行尾 `\` + `N` 个 `#` + 可选水平空白 + 换行符 构成续行，抑制该换行符。
- **转义序列**（由 `\` + `N` 个 `#` 触发；当 `N > 0` 时，单独的 `\` 按字面保留）：
  - `\n`、`\r`、`\t`、`\\`、`\"`、`\'`、`\$`、`\0`
  - `\xHH`：2 位十六进制，在字符串中写入**原始单字节 `U8`**
  - `\u{H...}`：1–6 位十六进制 Unicode 标量值（`<= 0x10FFFF` 且非代理项），编码为 UTF-8
- **字符串内插**（由 `$` + `N` 个 `#` + `{expr}` 触发，如 `${expr}`、`$#{expr}`）：
  - 裸 `$`（如 `"$100"`、`"$HOME"`）按字面保留。
  - `expr` 类型必须为 `String`、`Bool`、`Char`、内置整数/浮点、`dyn ToString`，或实现了 `ToString(self) -> String` 的类型（否则报 `SEM057`）。
  - `@NoGc` 函数内禁止使用字符串内插（`SEM041`）。


#### 2.7.4 字符与字节字面量

- **字符 `'...'`**：类型为 `Char`（32 位 Unicode 标量值）。单行、非空，包含单个合法 UTF-8 字符或字符串转义序列（其中 `\xHH` 按 Unicode 码点编码）。
- **字节 `b'...'`**：类型为 `U8`。仅允许单个 ASCII 字节（`< 0x80`）或字节转义（`\n`、`\r`、`\t`、`\\`、`\"`、`\'`、`\$`、`\0`、`\xHH`）；`\u{...}`、非 ASCII 字节与未知转义均为词法错误。
- **字节串 `b"..."` / `b#"..."#`**：默认类型为只读 `Slice[U8]`（静态区零拷贝，`@NoGc` 兼容）；期望类型为 `Array[U8, N]` 或 `Array[U8, _]` 时贴合定长数组。支持 `\` + `N` 个 `#` 触发字节转义，不支持内插、`\u{...}`、非 ASCII 字节与 `b"""..."""`；当 `N > 0` 时允许包含原始换行符，`N == 0` 拒绝未转义换行。

---

## 3. 模块、包与作用域

### 3.1 源文件与目录即模块

- **目录与模块**。同一模块目录中参与本次构建的 `.lin` 文件共享模块级声明，无需模块头。同一包中的子目录构成不同模块。包别名与模块路径按第 3.2 节解析。
- 目录扫描忽略以 `.` 或 `_` 开头的条目。常规构建跳过 `*_test.lin`。启用测试收集的命令（包括 `lin check --include-tests`）还可装载测试源和本包的开发依赖。
- 源文件依次包含文件文档注释、文件级注解、导入和顶层声明，各部分都可省略。`@file:` 出现在导入或声明之后，或 `import` 出现在普通声明之后，报告 `SYN003`。需要按条件排除整个文件和它的导入时，使用 `@file:When`。

```ebnf
SourceFile = { FileAttr sep } { ImportDecl sep } { TopItem sep } .
```

### 3.2 导入声明与同包重导出 `pub import`

```ebnf
ImportDecl  = { Attr } [ "pub" ] "import" ModulePath [ "as" ident | "{" ImportItems "}" ] .
ModulePath  = ident { "." ident } .
ImportItems = ImportItem { sep ImportItem } [ sep ] .
ImportItem  = ident [ "as" ident ] .
```

- 支持命名空间导入（`import std.os`）、别名导入（`import std.os as o`）与显式选择性导入（`import std.os { Args; Exit as OsExit }`）。
- 选择性导入若引用目标模块不存在的符号，报 `SEM032`；引用不可见符号，报 `SEM031`。
- **同包显式重导出 `pub import mod.sub { A; B as C }`** 与 `alias` 统一落入同一 `AliasMeta` 符号解析机制，受以下 5 条硬边界约束：
  1. **同包边界与显式列表**：`pub import` 仅允许在同一 `[package]` 内的子模块之间使用显式符号列表（`pub import pkg.sub { A; B as C }`）；禁止跨包重导出（`SEM031`），禁止整模块 `pub import mod.sub`、`pub import mod.sub as m`、通配符 `*` 以及 `internal import`（`SYN001`）。
  2. **泛型函数转发边界**：允许直接转发未特化的泛型函数（不带 `[...]`，保留多态签名），禁止对函数或常量附加 `[T]` 泛型参数或偏特化（`SEM032`）。
  3. **仅限模块级符号**：仅允许重导出模块顶层声明（类型、Trait、函数、常量、全局变量与别名），禁止成员级路径如 `Enum.Variant`、`Struct.Method`、`Struct.Field`（`SEM032`）。
  4. **循环检测与规范身份擦除**：在 Pass 1 阶段跨文件/跨子模块执行 DFS 循环检测，拒绝直接或间接的跨模块重导出/别名环（`SEM065`）；语义检查阶段完全擦除为源声明的规范身份（`TypeId`、规范 Trait 与规范符号名），完整保持孤儿规则（`SEM052`）、重复 Trait 实现检查（`SEM062`）、`dyn Trait` 等价性与 `--hot-update` 基线兼容，不生成包装函数。
  5. **无提权、`@When` 门控兼容与扩展方法隔离**：禁止提权导出源模块中的私有或 `internal` 符号（`SEM031`）；若目标受 `@When(...)` 门控，则重导出声明必须携带兼容的 `@When(...)` 条件（`SEM065`）；`pub import` 作为模块公开接口豁免未使用导入警告 `WARN004`；且不隐式泄漏源模块定义的扩展方法（调用方仍须显式导入定义扩展方法的模块）。
- 模块路径的首段可以是当前包名或依赖别名。清单包名中的 `-` 在导入名称中转换成 `_`。例如，包 `my-kit` 的 `src/sub` 模块可在包内通过 `import my_kit.sub` 引入。局部别名改变当前文件的导入名称，不改变声明的可见性。

### 3.3 包与依赖清单（概要）

包由 `lin.toml` 定义。`[package]` 的 `name` 指定包名，`entry` 默认指向 `src`。多个 `[[bin]]` 可以各自声明命令名 `name` 与入口 `entry`，共享库模块仍通过包名导入。下列输入影响名称解析和条件编译。

- `[package]` 中的 `lin` 约束编译器版本。单个版本号表示下界，精确匹配须加 `=`。在依赖项中，单个版本号则表示精确版本。
- `[dependencies]` 声明一般依赖。`"owner/name" = "^1.2.3"` 默认按短名导入。用 `alias = { pkg = "owner/name", version = "1.2.3" }` 指定别名。`path` 相对声明它的清单解析。`registry` 选择命名索引。`[target.windows.dependencies]` 等表仅对匹配目标生效。
- `[dev-dependencies]` 只进入启用开发依赖的本包构建，不沿包依赖传递。工作区可在 `[workspace.dependencies]` 声明共享项，由成员以 `alias = { workspace = true }` 引用，成员共享根目录的 `lin.lock`。
- `[features]` 的条目展开为本包的功能和可选依赖。`default` 给出默认集合。根包的显式 `--features` 替换该集合，`--features=` 选择空集。依赖项以自己的 `features` 字段选择功能，根包同名功能不自动传入。`BuildTarget.Feature("name")` 查询当前包。
- 同一导入名必须解析到兼容的包与版本，冲突报告 `PKG007`。约束支持精确版本、`^`、`~`、`*` 和比较范围。锁文件记录解析的来源与版本。`--locked` 要求锁与清单匹配，`--offline` 禁止联网，`--frozen` 同时施加两项约束。
- `bare`、`unsafe`、`shared`、`static`、`no_libc`、`hot_update`、`sourcemap` 分别影响运行时、包内默认检查上下文或产物。包级 `unsafe = true` 不改变对外函数签名。裸机依赖按第 10.5 节检查。

### 3.4 可见性

| 修饰符 | 可见范围 |
|---|---|
| （默认，无修饰符） | 仅当前模块内可见 |
| `internal` | 同一 `[package]` 内跨子目录可见，跨包不可见 |
| `pub` | 公开，跨模块与跨包均可见 |

- `struct` 字段默认模块私有；跨模块禁止读写非公开字段，也禁止以字面量或位置语法直接构造包含非公开字段的具名 `struct`（`SEM031`）。
- 匿名 `struct` 字段恒为公开。
- 越权访问任何声明、字段、常量或方法均报 `SEM031`。
- `alias` 同样遵循上述三级可见性：模块私有（默认）、`internal alias`（仅同一 `[package]` 内跨子模块可见，禁止跨包访问）与 `pub alias`（公开）。禁止通过 `pub alias` 或 `pub import` 将私有或 `internal` 目标提权为 `pub`，亦禁止通过 `internal alias` 将模块私有目标提权为 `internal`（`SEM031`）。

### 3.5 作用域与名称遮蔽

- 局部作用域优先于模块级作用域与导入作用域。
- 局部 `let` / `var` / `const` 允许遮蔽外层局部变量与形参；同一 `let` 解构模式内禁止重复绑定同名变量。

同一块内的再次绑定从新绑定生效处开始遮蔽旧绑定。可变性取决于新绑定，离开块或循环后恢复外层绑定。重复的模块级函数、同一文件内重复的固有实现和冲突的 Trait 实现报告 `SEM062`。整数枚举的重复判别值报告 `SEM075`。

> **实现说明**：参考编译器对不同种类的重复声明检查不一致。重复的结构体、枚举、类型别名或模块常量可能被后一个声明覆盖。程序不应依赖这种覆盖行为。

### 3.6 命名与接收者约定

命名按语法角色分层，不随 `pub` 改变大小写：

- **类型、`trait`、`enum` 变体、函数与方法**：一律 `PascalCase`（外部平台或 C ABI 符号名统一写在 `@Extern("...")` 字符串参数中，Lin 侧函数标识符不得使用蛇形命名或下划线）。
- **`struct` 字段、形参、局部变量、函数值绑定**：`camelCase`。
- **常量 `const`**：`SCREAMING_SNAKE_CASE`。
- **缩写词规则**：公共符号中的缩写词统一使用 `PascalCase`（如 `Fs`、`Os`、`Io`、`Ip`、`Url`、`Utf8`、`Ascii`、`Http`、`Tcp`、`Udp`、`Dns`、`Gc`、`Cpu`、`Crc`、`Sha`、`Fnv`、`Irq`、`Eof`、`Wasi`、`Ios`、`Ohos`）；仅 C ABI 标量前缀 `C*`（`CChar`、`CInt`、`CVoid`、`CFunc`、`CStr`）与编译器内建 `BuildTarget.*` / `TargetOS`（`.MacOS`、`.FreeBSD`）例外。
- **去模块前缀重复（No Stuttering）**：常规核心类型与包级函数不重复所在模块名（如 `json.Value`、`tls.Config`、`tls.Stream`、`gen.Phase`、`cpu.Feature`、`hot.Report`、`rand.Bytes`）；仅错误类型 `*Error` / `*ErrorKind` 统一保留模块前缀（如 `IoError`、`JsonError`、`HttpError`）以便跨模块组合错误。
- **配置结构体与构建器区分**：带字段默认值的纯数据配置结构体统一以 `*Config` 结尾（如 `fs.OpenConfig`、`http.ClientConfig`、`net.ListenConfig`、`json.ParseConfig`、`tls.Config`、`testing.PropConfig`），避免与核心类型 `Option[T]` 混淆；仅必须分步拼装并调用 `.Build()` 的有状态构建器使用 `*Builder`（如 `StringBuilder`）。
- **编解码器与流式读写分层**：实现 `std.serde` 协议的格式编解码器统一命名为 `Encoder` / `Decoder`；底层零 DOM 逐 token 流式读写器命名为 `Writer` / `Reader`（如 `json.Writer` / `json.Reader`）。
- **方法接收者约定（`self` vs `var self`）**：
  - 只读方法以及持有 GC 堆句柄且不修改外层句柄自身字段的类型（如 `List.Push`、`Map.Set`、`std.sync.{Once, Lazy, WaitGroup, RwLock}`）使用 `self`。
  - 原位修改值字段、移动游标、写入底层缓冲、执行状态切换/幂等关闭，或原地内嵌原子单元的值类型（如 `Close.Close`、`List.Pop`、`List.Set`、`io.Reader.Read`、`io.Writer.Write`、`std.bytes.Buffer` 读写与 `core.sync.{SpinLock, OnceFlag}`）使用 `var self`。

---

## 4. 类型系统

### 4.1 类型语法与优先级

```ebnf
Type       = PrefixType [ "!" PrefixType ] .
PrefixType = ( "^" | "*" | "?" ) PrefixType | PrimaryType .
PrimaryType = TypeName [ "[" TypeArgList "]" ]
            | "dyn" TypeName [ "[" TypeArgList "]" ]
            | "(" Type ")"
            | "(" [ ParamTypeList ] ")" "->" Type
            | "struct" "(" [ TypeList ] ")"
            | "struct" "{" [ AnonFieldDecls ] "}" .
```

类型级优先级（由高到低）：

1. 原子类型（具名类型、泛型实例化、`dyn Trait`、括号分组 `(T)`、函数类型、匿名结构）。
2. 前缀类型（右结合）：`^T`、`*T`、`?T`（`??T` 拆分为 `?(?T)`）。
3. `Result` 类型（**非结合**）：`T ! E`。

因此 `?T ! E` 解析为 `(?T) ! E`，`T ! ?E` 解析为 `T ! (?E)`，`(A) -> B ! C` 解析为 `(A) -> (B ! C)`；需要嵌套时使用 `(T)` 分组（如 `?(I64 ! String)`、`(A ! B) ! C`）。

### 4.2 基础标量与 `Unit`

- **布尔**：`Bool`（`true` / `false`）。
- **有符号整数**：`I8`、`I16`、`I32`、`I64`、`I128`（16 字节、8 字节对齐，提供 `@NoGc` `FromParts(lo: U64, hi: I64) -> I128`、`Low() -> U64`、`High() -> I64`）、`ISize`（指针宽度，32 或 64 位）；均内建关联常量 `MIN`、`MAX`（如 `I64.MAX`、`I128.MIN`、`ISize.MIN`）。
- **无符号整数**：`U8`、`U16`、`U32`、`U64`、`U128`（16 字节、8 字节对齐，提供 `@NoGc` `FromParts(lo: U64, hi: U64) -> U128`、`Low() -> U64`、`High() -> U64`）、`USize`（指针宽度，32 或 64 位）；均内建关联常量 `MIN`、`MAX`（如 `U64.MAX`、`U128.MAX`、`USize.MAX`）。
- **浮点**：`F16`（IEEE-754 半精度 binary16，2 字节，提供 `@NoGc` `FromBits(U16) -> F16` 与 `ToBits() -> U16`）、`F32`（IEEE-754 单精度）、`F64`（IEEE-754 双精度）；均内建关联常量 `MIN`、`MAX`、`EPSILON`。
- **字符**：`Char`（32 位 Unicode 标量值）。
- **单元类型**：`Unit`（唯一值 `.()` / `.{}`）。
- **平台 C ABI 整数**（`core.ffi`）：`CVoid`、`CChar`、`CShort`、`CUShort`、`CInt`、`CUInt`、`CLong`、`CULong`、`CLongLong`、`CULongLong`、`CSize`、`CSSize`（按目标 ABI LLP64/LP64 映射原生宽度）。

### 4.3 `String`

`String` 是双字只读字节视图 `{ data, len }`（64 位下 16 字节，32 位下 8 字节），与 `Slice[U8]` 布局同构，约定为 UTF-8 编码，**不保证以 `\0` 结尾**。

- 切片操作为 O(1) 零拷贝，按字节索引，不因 UTF-8 边界 panic。
- 字符迭代（`Chars()`）对非法 UTF-8 序列以 `U+FFFD` 容错解码；严格校验与深拷贝由 `std.strings` 提供。

### 4.4 结构体 `struct` 与匿名结构

`struct` 为**值类型**，默认按值拷贝、栈分配友好：

```ebnf
StructDecl  = [ Vis ] "struct" ident [ TypeParams ] ( StructBody | TupleBody ) .
StructBody  = "{" [ StructField { sep StructField } [ sep ] ] "}" .
StructField = { Attr } [ Vis ] [ "let" ] ident ":" Type [ "=" Expr ] .
TupleBody   = "(" [ TupleField { "," TupleField } [ "," ] ] ")" .
TupleField  = { Attr } [ Vis ] [ "let" ] Type [ "=" Expr ] .
```

- **具名结构**（`struct Point { x: I64; y: I64 = 0 }`）与**位置元组结构**（`struct Pair(I64, String)`，按 `.0` / `.1` 访问）均为标称类型。
- 具名空结构 `struct Empty {}` 必须保留花括号，为独立标称类型。
- 字段默认随宿主可变；添加 `let` 修饰（`let id: I64`）表示构造后禁止单独写入或传入 `var` 参数（`var` 宿主整体重赋值仍允许）。字段声明禁止显式写 `var`。
- **匿名结构**：`struct(I64, String)` 与 `struct { a: I64; b: String }` 采用**结构等价**（具名匿名结构按声明顺序匹配字段名与类型）；字段恒为 `pub`，禁止 `let`/`var` 修饰、默认值与注解。
- 0 字段匿名结构 `struct()` 与 `struct {}` 统一归一化为 `Unit`。
- 所有字段均支持等值比较的纯值 `struct`（含匿名结构）默认支持 `==` / `!=`；具名结构允许显式 `def T: Eq` 覆盖。

构造时，显式给出的字段值优先。缺少的字段须有可用的默认值，否则构造不成立。`let` 字段限制初始化后的字段写入，和绑定本身能否重新赋值是两个独立条件。例如，`var p` 可以被完整的新值替换，不能据此改写 `p` 中以 `let` 声明的字段。

### 4.5 枚举 `enum`

`enum` 为代数数据类型（ADT），值类型：

```ebnf
EnumDecl    = [ Vis ] "enum" [ "(" Type ")" ] ident [ TypeParams ] "{" [ EnumVariant { sep EnumVariant } [ sep ] ] "}" .
EnumVariant = ident [ TupleVariant | StructBody | "=" Expr ] .
TupleVariant = "(" [ Type { "," Type } [ "," ] ] ")" .
```

- 支持无载荷变体（`Quit`）、位置载荷变体（`Resize(I64, I64)`）与具名载荷变体（`Click { x: I64; y: I64 = 0 }`，支持默认值）。
- **无载荷底层整数枚举**：`enum(U32) FileMode { Read = 1; Write = 2 }`。底层类型须为 64 位及以内的整数类型（`enum(I128)` 与 `enum(U128)` 被拒绝，报 `SEM075`）。判别值默认从 `0` 自增，须为编译期常量且无越界/重复（否则报 `SEM075`）；带底层类型时禁止声明泛型参数或载荷。读取底层整数使用 `mode as U32`；编译器自动生成安全构造 `E.FromRaw(n: Int) -> ?E`。
- 所有载荷均可比较的 `enum` 默认支持 `==` / `!=`。

### 4.6 数组 `Array[T, N]` 与切片 `Slice[T]`

- **`Array[T, N]`**：定长值数组，栈/内联分配，满足 `@NoGc`。`N` 必须为非负编译期整数常量（字面量或简单 `const` 四则折叠，否则报 `SEM072`）。在集合字面量局部变量类型注解中可省略为 `Array[T, _]` 或 `Array`。
- **`Slice[T]`**：严格只读双字 `{ data, len }` 连续视图，无 `cap`，不可扩容，不可原位修改元素；支持 `[a..b]` 二次切分，满足 `@NoGc` 与 `bare`。其栈源逃逸规则见第 9.3 节。
- **视图与副本**。复制 `Array` 复制其元素值。复制 `Slice` 只复制视图。只读约束限制通过该视图写入，并不冻结其他别名所见的底层存储。在存储不变的前提下，`let a = [1, 2, 3]`、`let b = a[0..2]`、`a[1] = 10` 依次执行后，`b[1]` 为 `10`。需要独立快照时必须复制元素。

### 4.7 `Option[T]`（`?T`）与 `Result[T, E]`（`T ! E`）

- `?T` 等价于 `Option[T]`（变体 `Some(T)` / `None`）。
- `T ! E` 等价于 `Result[T, E]`（变体 `Ok(T)` / `Err(E)`）。
- 赋值和返回时须构造相应变体，例如 `let value: ?I64 = .Some(3)`。单独的 `3` 不会隐式包装成 `.Some(3)`。值的逻辑含义与下表的物理编码无关。
- **`Option` 内置 Niche 布局优化**：

| 类型 | 布局大小（64 位） | `None` 编码 | FFI-safe |
|---|---|---|---|
| `?*T` / `?core.ffi.CFunc[F]` | 8 字节 | 空指针 `0` | 是 |
| `?^T` / 托管容器句柄 | 8 字节 | 空指针 `0` | 否 |
| `?String` / `?Slice[T]` | 16 字节 | `len = -1` | 否 |
| `?dyn Trait` | 16 字节 | `vtable` 空指针 `0`（`data` 置空） | 否 |
| `?((A) -> B)` | 16 字节 | `fn` 空指针 `0`（`env` 置空） | 否 |
| `?Enum`（无载荷且无底层类型） | 4 字节 | 变体计数哨兵值 | 否 |
| `?Char` | 4 字节 | 非法标量位模式 | — |
| `?Bool` | 1 字节 | 非 `0`/`1` 位模式 | — |

### 4.8 引用、指针与函数类型

- **GC 托管引用 `^T`**：指向 GC 托管堆对象的非空引用，由 `box Expr` 创建。支持 1 层自动解引用（`StripRef`）读写字段与调用方法；禁止用户写 `def ^T`，禁止对 `^T` 做指针算术。
- **非托管裸指针 `*T`**：非空裸指针（可空写 `?*T`），GC 不扫描，`*T` 本身零方法。`*Unit` / `*core.ffi.CVoid` 对应 C `void*`。
- **C 函数指针 `core.ffi.CFunc[F]`**：由 `core.ffi.CFunc.Of(MyFn)` 构造，可空写 `?core.ffi.CFunc[F]`，调用必须在 `unsafe` 内（另有 `Addr(self) -> USize` 与编译期 `\0` 字面量 `core.ffi.CStr(s)`）。
- **函数与闭包类型**：`(P1, P2) -> Ret`（形参可带 `var` 修饰，如 `(var I64) -> Unit`，与非 `var` 签名严格区分）。闭包由 GC 自动托管捕获环境，与普通函数共享同一函数类型。

### 4.9 `trait` 与 `dyn Trait`

- `trait` 声明行为契约，支持前置父 Trait 约束（`trait Sub: Super1, Super2 {}`，禁止循环继承，报 `SEM073`）、泛型参数（`trait Iter[T]`）与默认方法体。
- `dyn Trait` 为动态分派对象类型（双字胖指针：数据指针 + 虚表指针）；`dyn Sub` 平铺父 Trait 方法。
- 若本 Trait 或父 Trait 中任一方法的返回类型或非接收者参数类型引用 `Self`，则不能将具体值转换成该 `dyn Trait`。`self` 接收者本身不触发此限制。此类方法可通过静态泛型约束使用。
- 没有 `self` 的关联函数可由满足约束的类型参数调用。例如，下列 `Make` 的返回类型由调用处的 `T` 决定。

```lin
trait FromInt {
    fun FromInt(n: I64) -> Self
}

fun Make[T](n: I64) -> T where T: FromInt {
    T.FromInt(n)
}
```

- `Any` 为内置空标记 Trait，所有具体类型自动满足。所有 `dyn` 值支持 `d.Is[T]() -> Bool` 与 `d.Downcast[T]() -> ?^T`（基于虚表 `type_id` O(1) 比对，目标类型 `T` 须为具体类型，不允许 `dyn Trait` 跨接口转型，否则报 `SEM050`）。

### 4.10 统一符号别名 `alias`

```ebnf
AliasDecl = [ Vis ] "alias" ident [ TypeParams ] "=" Type .
```

`alias` 为上下文关键字（仅在顶层声明后接 `ident` 时生效，仍可用作普通局部变量或字段名），与 `pub import mod.sub { A; B as C }` 共享统一的语义表示与以下三条硬约束：

1. **右侧严格复用类型语法 `Type`**：右侧由 `ParseType()` 解析，零文法歧义。纯路径（如 `sub.Foo` 或 `Bar`）可透明解析为类型、Trait、函数、泛型函数、常量或全局变量；带类型构造子（如 `^T`、`?T`、`(I64) -> I64`、`List[T]`、`dyn Reader`）则固定解析为类型或 Trait 别名。
2. **统一 `AliasMeta` 与规范身份擦除**：所有 `alias` 与 `pub import` 在 Pass 1 阶段统一建立 `AliasMeta`、执行跨文件/跨子模块 DFS 循环检测（`SEM065`）并完全擦除为规范目标身份（共享同一 `TypeId`、Trait 规范名与底层符号名，O(1) 展开且零包装代码）。禁止别名成员级路径（`Enum.Variant`、`Struct.Method`、`Struct.Field`，`SEM032`）、禁止 `def Alias`（`SEM066`）、禁止可见性提权（`SEM031`）、对 `@When(...)` 门控目标的公开/包内重导出须具备兼容的 `@When(...)` 守卫（`SEM065`）。
3. **泛型参数 `[T]` 仅限类型与 Trait**：仅类型别名与 Trait 别名允许声明 `[T]` 或在右侧使用泛型实参（如 `pub alias StrMap[V] = Map[String, V]`）；函数、泛型函数与常量别名禁止声明 `[T]` 或附带 `[...]` 偏特化（`SEM032`），泛型函数通过裸路径直接透明转发（如 `pub alias Id = sub.Identity`）。

**`internal alias` 可见性规则**：`internal alias` 在同一 `[package]` 内跨子模块可见，可指向本模块或同包其他模块的 `pub`/`internal` 符号，但不可跨包访问，也不可经由 `pub alias` 或 `pub import` 提权为 `pub`（`SEM031`）。

### 4.11 泛型与不变性

- `struct`、`enum`、`trait`、`def`、`fun` 均支持 `[T, U]` 泛型参数。
- 泛型参数具有不变性。即使 `T` 实现了某个 Trait，也不能将 `List[T]` 隐式解释为 `List[dyn Trait]`。
- `where` 约束仅允许写在 `trait`、`def`、`fun` 上（`struct` / `enum` / `alias` 禁止约束）；不支持 `[T: A]` 内联约束，多约束统一使用 `&` 连接（如 `where T: A & B`）。
- 泛型体在声明处按约束单次类型检查；调用点仅做签名实例化（不满足约束报 `SEM061`）。
- 接收者类型和方法可分别声明类型参数。例如 `def[T] Reading[T]` 中的 `fun With[U](self, note: U) -> struct(T, U)` 通过 `r.With[String]("ok")` 指定 `U`，`T` 来自 `r` 的类型。
- 带条件的实现只在替换类型实参后满足 `where` 约束时可用。`def[T] Wrap[T]: Tag where T: Tag` 使满足约束的 `Wrap[T]` 实现 `Tag`，不会使所有 `Wrap` 实例都具备该能力。约束不能用来绕过实现唯一性检查。

---

## 5. 类型推导与转换

### 5.1 期望类型下推

带注解的绑定、函数形参、字段初始化、返回位置、条件分支和赋值目标可以提供期望类型。检查器把该类型传给待检查的子表达式。相等比较也可从已有类型的一侧取得上下文。`box` 在预期 `^U` 时把 `U` 传给内部表达式。

- **值构造字面量** `.{ ... }` / `.( ... )`：贴合具名/泛型/匿名 `struct` 或 `Unit`（支持默认值填充）；无期望类型时非空推导为匿名结构，空 `.()`/`.{}` 推导为 `Unit`。
- **隐式枚举成员** `.Variant` / `.Variant(...)` / `.Variant { ... }`：贴合目标 `enum`；无期望类型时报错 `SEM048`。
- **序列字面量** `[e1, e2, ...]`：贴合 `List[T]`、`Set[T]`、`Slice[T]` 或 `Array[T, N]`（编译期校验长度等于 `N`）；无期望类型时非空默认构造 `List[T]`，空 `[]` 须有目标类型（`SEM059`）。
- **映射字面量** `["k": v, ...]`：空 `[:]` 须有 `Map[K, V]` 上下文（`SEM059`）。
- **无后缀数值字面量**：按目标数值类型适配并做溢出校验（越界报 `SEM010`）。
- **容器关联构造**：`Array.Zero()`、`List.New()`、`Map.New()`、`Set.New()`、`Channel.New(...)`、`atomic.Ptr.Null()` 按期望类型补全泛参；`alloc.Free(p)`、`Mutex.New(val)` 按实参正向推导。
- **省略注解**：局部变量右值为集合字面量时允许写 `let s: Set = [1, 2]`、`let sl: Slice = [1, 2]`、`let arr: Array = [1, 2]`、`let buf: Array[U8, _] = [1, 2]`、`let mp: Map = ["a": 1]`；无字面量右值或声明签名位置禁止省略（`SEM059`）。

### 5.2 隐式转换

Lin 仅允许以下受控隐式转换：

1. 匿名 `struct` 结构等价匹配。
2. 在期望 `dyn Trait` 时，满足该 Trait 且符合第 4.9 节动态分派条件的具体值 `T` 或引用 `^T` 可以隐式转换。`Any` 接受任意非 `dyn` 具体类型。
3. 无后缀整数/浮点字面量（及由其构成的纯字面量一元/二元表达式）在值域内适配目标整数或浮点类型；已有明确类型的数值变量或表达式必须使用显式 `as` 转换。

### 5.3 显式转换 `as` 与库转换矩阵

所有合法 `expr as T` 均为纯值/位模式转换，**从不访存、从不伪造 `^T`、无需 `unsafe`**。非法 `as` 报 `SEM050`。

| 源类型 | 目标类型 | 转换方式 | 约束与说明 |
|---|---|---|---|
| 数值标量（固定宽整数含 `I128`/`U128` / `ISize` / `USize` / C 整数 / `F16` / `F32` / `F64`） | 数值标量 | `x as T` | 二进制补码截断/扩展与 IEEE-754 单次舍入（`F64 <-> F16` 无二次舍入） |
| `Bool` | 整数（`<Int>`） | `b as T` | `false -> 0`、`true -> 1`（任意整数类型，如 `I64`、`U8`） |
| 整数（`<Int>`） | `Bool` | **禁止** | 显式写 `x != 0`（`SEM050`） |
| `Char` | 整数（`<Int>`） | `c as T` | 按 `U32` 读取 Unicode 标量值并截断/零扩展（如 `U32`、`I64`、`U8`） |
| `U8` | `Char` | `b as Char` | `0..255` 恒为合法 Unicode 标量 |
| `U32`（或其他整数先 `as U32`） | `Char` | `Char.FromCode(n)` | 禁止 `as`（`SEM050`）；返回 `?Char`（`std.strings`） |
| 无载荷 `enum` | 整数（`<Int>`） | `e as T` | 读取判别值并按补码截断/扩展（如 `U32`、`I64`） |
| 整数（`<Int>`） | `?enum(Int)` | `E.FromRaw(n)` | 禁止 `as`；安全校验返回 `?E` |
| 带载荷 `enum` / `struct` | 整数（`<Int>`） | **禁止** | 使用 `match` 或读取字段（`SEM050`） |
| `T` / `^T` | `dyn Trait` | `x as dyn Trait` | 需满足第 4.9 节的约束。具体值转换需要装箱，已有引用可复用所指对象 |
| `dyn Trait` | `?^T` / `Bool` | `d.Downcast[T]()` / `d.Is[T]()` | 基于虚表 `type_id` O(1) 比对 |
| `*T` / `CFunc[F]` | `*U` / `CFunc[G]` | `p as *U` / `p as CFunc[G]` | 位模式重解释；解引用/调用须在 `unsafe` 内 |
| `*T` / `CFunc[F]` | 整数（`<Int>`） | `p as T` | 读取地址数值并截断/扩展，满足 `@NoGc`（推荐 `USize`） |
| 整数（`<Int>`） | `*T` / `CFunc[F]` | `a as *T` / `a as CFunc[F]` | 位模式构造；解引用/调用须在 `unsafe` 内 |
| `*T` / 整数 | `^T` | **禁止** | 隔离托管与非托管堆（`SEM050`） |
| 左值（栈变量/字段/定长数组元素） | `*T` | `unsafe &x` | 零分配取物理地址，仅在调用栈帧有效 |
| `^T` / `String` / `List[T]` / `Slice[T]` | `*...` | `fixed (x) { unsafe x.AsPtr() }` | 托管对象与切片须同时位于 `fixed` 与 `unsafe` 内 |
| `Array[T, N]` | `Slice[T]` | `arr.AsSlice()` | 零拷贝值视图，满足 `@NoGc` |
| `String` | `?*U8`（`\0` 结尾） | `std.ffi.ToCString(s)` | 堆分配拷贝并追加 `\0`（含 `\0` 或 OOM 返回 `.None`），需 `unsafe core.alloc.Free` |
| `*U8` / `*CChar` | `String` | `unsafe std.ffi.StringFromC(p)` | 拷贝至 GC 托管 `String` |
| 标量 | `String` | `x.ToString()` / `"${x}"` / `DebugString(x)` | 无隐式 `ToString` |
| `String` | `I64` / `U64` / `F64` | `I64.Parse(s)` 等 | 严格解析返回 `?T`（`std.strings`，不做隐式 `Trim()`） |

### 5.4 `?.`、`?[i]`、`??` 与 `try`

- **可选访问**。`expr?.field`、`expr?.Method(...)`、`expr?[i]` 和 `expr?[a..b]` 要求接收者为 `?T`，否则报告 `SEM063`。接收者为 `.None` 时短路。访问一个 `U` 值得到 `?U`。字段本身为 `?U` 时，`?.` 保留单层可选结果。接收者存在时仍适用普通下标的边界检查。
- **`lhs ?? rhs`**：要求 `lhs` 为 `?T` 或 `T ! E`（否则报 `SEM063`）；右结合、惰性求值，仅在 `lhs` 为 `None` / `Err` 时求值 `rhs`。
- **`try expr`**：要求 `expr` 为 `?T` 或 `T ! E`，且当前外层函数/闭包具有兼容的返回类型（同为 `?U` 或同错误类型 `U ! E`，否则报 `SEM064`）；成功解包为 `T`，失败立即从当前函数返回。禁止在 `defer` 或 `recover` 内部使用 `try` 向外跳出（`SEM055`）。

```lin
struct Params { value: ?String }
fun Read(p: ?Params) -> ?String { p?.value }
```

当 `p` 缺失或 `p.value` 缺失时，`Read` 均返回 `.None`。若要区分这两种原因，先用 `match` 检查外层选项。

---

## 6. 声明与绑定

### 6.1 常量与变量绑定

| 关键字 | 允许位置 | 可变性 | 要求与说明 |
|---|---|---|---|
| `const` | 顶层、`def` 块、局部 | 编译期常量 | 类型可由常量表达式推导。显式标注时按目标类型检查。`@Embed` 和必填的 `@BuildParam` 使用带类型、无初始值的顶层声明（第 11.4 节） |
| `let` | 局部 | 运行期不可变 | 禁止重赋值与写入值类型字段/元素（`SEM016`）；禁止 `let _ = expr`（`SEM070`）；支持不可失败解构 `let .(a, b)` / `let .{ x }` / `let [a, b]`（仅限 `Array[T, N]`） |
| `let` | 模块顶层 | 不可重绑定 | 仅允许并发安全同步类型（`core.atomic.*`、`Mutex[T]`、`Channel[T]`、`SpinLock`、`OnceFlag`、`Once[T]`、`Lazy[T]`、`WaitGroup`、`RwLock[T]` 及仅由其组成的 `struct`，否则报 `SEM047`） |
| `var` | 局部 | 运行期可变 | **模块顶层禁止裸 `var`** |
| `unsafe var` | 模块顶层 | 运行期可变 | 读写必须在 `unsafe` 内（`SEM040`）；可附加 `@ThreadLocal` |

`let` 限制绑定的重新赋值。对于 `^T`、`List[T]` 或其他共享句柄，复制绑定保留对同一对象或存储的访问。允许通过这些类型提供的接口执行相应的内部修改。值类型中的 `let` 字段仍受第 4.4 节的约束。

### 6.2 函数声明与参数

```ebnf
FuncDecl    = [ Vis ] [ "unsafe" ] "fun" ident [ TypeParams ] "(" [ ParamList ] ")" [ "->" Type ] [ WhereClause ] [ Block ] .
ParamList   = Param { "," Param } [ "," ] .
Param       = [ "var" ] ( "self" | ident ":" [ "..." ] Type ) | "..." .
```

- 仅带 `@Extern` 或 `@Intrinsic` 的函数允许省略函数体。
- 省略返回类型时默认为 `Unit`。
- **形参可变性**：形参默认不可变（禁止显式写 `let`）。需要原位修改时写 `var x: T` 或 `var self`。
  - 调用点传入非 `self` 的 `var` 参数时**必须显式写 `var <lvalue>`**；传给非 `var` 参数时**禁止**写 `var`（`SEM056`）。
  - `var` 实参必须为可变左值（`SEM016`）。
  - `var` 形参禁止被闭包或 `spawn` 捕获（`SEM074`）。
- **Lin 类型安全可变参数（`name: ...T`）**：仅允许作为普通函数、方法、泛型函数与 Trait 方法的最后一个形参（禁止与 `var` 或 Lambda 同用，`SEM058`）。在函数体内精确等价于 `Slice[T]`。调用点自动将实参打包为栈上只读 `Slice[T]`，或通过唯一可变槽位实参 `...expr` 将已有 `Slice[T]` O(1) 零拷贝展开转发。
- **C 可变参数（`, ...`）**：仅允许作为无函数体 `@Extern` 函数的最后一个形参，且至少含一个固定参数；禁止 `...expr` 展开，所有变参实参须通过 FFI-safe 检查（`SEM043` / `SEM058`）。
- 无函数参数默认值与具名实参。

### 6.3 `def` 块、孤儿规则与扩展方法

```ebnf
DefDecl = "def" [ TypeParams ] TypeName [ "[" TypeArgList "]" ] [ ":" TraitList ] [ WhereClause ] "{" [ DefMember { sep DefMember } [ sep ] ] "}" .
TraitList = TraitRef { "," TraitRef } .
```

- **固有实现 `def Type { ... }`**：定义实例方法、关联方法与关联 `const`。同一文件内对同一类型的 `def Type` 必须唯一（`SEM062`）。
- **Trait 实现 `def Type: Trait1, Trait2 { ... }`**：支持同目标同条件的多 Trait 合并实现。每对 `(Type, Trait)` 全局唯一（`SEM062`）。声明处强校验缺失方法、签名匹配与父 Trait 已满足（`SEM073`）。同一类型的方法命名空间扁平共享；跨 `def Type` / `def Type: Trait` 或不同泛型 Trait 实例（如 `ConvertTo[I64]` 与 `ConvertTo[String]`）定义同名方法会报 `SEM062`（需改名或用轻量包装 `struct` 隔离）。
- **孤儿规则**：`def Type: Trait` 仅允许在定义 `Type` 或定义 `Trait` 的模块内声明，禁止泛化覆盖（`SEM052`）。经由 `alias` 或 `pub import` 引入的类型与 Trait 均先擦除为规范身份，无法借别名绕过孤儿规则或重复 Trait 实现检查（`SEM062`）。
- **扩展方法**：普通 `def Type { ... }` 允许为外部导入类型或内置基元类型扩展方法，且**仅在当前模块或显式 `import` 该扩展模块的调用作用域内生效**（`pub import` 仅重导出显式列出的模块级符号，不隐式泄漏源模块的扩展方法）。固有方法优先；多个导入模块提供同名扩展方法时报错 `SEM051`。

### 6.4 运算符 Trait

仅开放以下同类型固定签名的 0 泛参内置运算符 Trait（含 `Self` 参数者禁止装箱为 `dyn`）：

| Trait | 驱动运算符 | 说明 |
|---|---|---|
| `Eq` | `==`、`!=` | 具名 `struct`/`enum` 可覆盖默认结构相等 |
| `Ord: Eq` | `<`、`<=`、`>`、`>=` | `Cmp(self, other: Self) -> Ordering`，自动蕴含 `Eq` |
| `Add` / `Sub` / `Mul` / `Div` / `Rem` | `+` `-` `*` `/` `%` | 复合赋值 `+=` 等直接降糖复用 |
| `Neg` | 一元 `-` | — |
| `BitAnd` / `BitOr` / `BitXor` / `BitNot` | `&` `\|` `^` `~` | 复合赋值 `&=` 等直接降糖复用 |

`<<` 与 `>>` 仅限内置整数类型（有符号 `>>` 为算术右移，无符号 `>>` 为逻辑右移）。不开放自定义 `Index` Trait。

---

## 7. 表达式

### 7.1 运算符优先级与结合性

由高到低排列（数字越大优先级越高，仅表示相对顺序）：

| 优先级 | 结合性 | 运算符 / 形式 |
|---:|---|---|
| 17 | 左 | 后缀：`.field`、`.0`、`.0.1`、`?.field`、`?.0`、`?[...]`、`(...)`、`[...]`、后缀 `{...}` |
| 16 | 右 | 一元符号与值前缀：`-`、`!`、`~`、`&`、`*`、`<-`（通道接收）、`try`、`box` |
| 15 | 左 | `as Type` |
| 14 | 左 | `*`、`/`、`%` |
| 14 | 右 | 作用域前缀：`unsafe`、`recover`、`spawn`、`fixed(...)` |
| 13 | 左 | `+`、`-` |
| 12 | 左 | `<<`、`>>` |
| 11 | 左 | `&`（按位与） |
| 10 | 左 | `^`（按位异或） |
| 9 | 左 | `\|`（按位或） |
| 8 | 左 | `..`（半开区间）、`..=`（闭区间） |
| 7 | **右** | `??`（空合并/兜底） |
| 6 | 左 | `<`、`<=`、`>`、`>=` |
| 5 | 左 | `==`、`!=`、`is Pattern` |
| 4 | 左 | `&&`（短路逻辑与） |
| 3 | 左 | `\|\|`（短路逻辑或） |
| 2 | 左 | `<-`（通道发送） |
| 1 | 右 | `panic expr`、`return [expr]`、Lambda `=> expr` / `x => expr` / `(params) => expr` |

赋值（`=`、`+=`、`-=`、`*=`、`/=`、`%=`、`&=`、`|=`、`^=`、`<<=`、`>>=`）仅为**语句**而非表达式，不可链式赋值。

### 7.2 复合字面量与构造

- **值构造字面量**：`.{ field: expr; ... }` 与 `.(e1, e2, ...)`（不受条件头 `suppressStructLit` 限制）。
- **具名结构/变体字面量**：`Point { x: 1; y: 2 }`、`Event.Click { x: 1; y: 2 }`（不支持字段同名简写 `Point { x }`）。在 `if`、`for`、`match` 头部与 `select` 分支中，为避免与块 `{` 冲突，禁止裸写具名结构字面量（用括号包裹或在 `.{}` 中使用）。
- **集合与映射字面量**：`[e1, e2]`、`[]`、`["k": v]`、`[:]`。禁止在同一 `[...]` 中混用键值对与普通元素。
- **堆分配 `box`**：`box Expr` 在 GC 托管堆上分配并返回 `^T`；期望类型 `^U` 穿透至子表达式。

### 7.3 成员访问、自动解引用与下标消歧

- **单层自动解引用（`StripRef`）**：`^T` 与 `*T` 访问字段或调用方法时自动解引用 1 层（`p.field`、`p.Method()`）。`*T` 的访问须在 `unsafe` 内。`^^T` 与 `**T` 不做多层自动解引用，须显式写 `(*pp).field`。
- **外层元方法优先**：当 `^T` 本身存在内置方法（如 `p.AsPtr()`）时优先于内层 `T`；显式调用内层使用 `(*p).Method()`。
- **嵌套位置元组下标**：`.0.1` 自动拆分为连续索引。
- **方括号消歧（泛型实参 vs 下标/切片）**：`base[...]` 不依赖标识符大小写。若紧跟结构体字面量 `{ ... }`，或括号顶层包含仅属于类型的语法特征（`,`、`?`、`??`、`->`、前缀 `^`、中缀 `!`、`dyn`、`struct`），则在语法期直接解析为显式泛型实参；含 `..` / `..=` 解析为切片；其余单参数 `base[X]` 在语义期按 `base` 的实际符号消歧——若 `base` 为类型、泛型函数或方法则视为泛型实参，若为值（如变量、常量、字段）则视为下标（因此 Unicode 标识符如 `排序[I64](xs)`、`列表[i].name` 以及全大写常量 `TABLE[i].name`、`OPS[i](x)` 均无歧义）。

### 7.4 Lambda 与 Trailing Lambda

- **箭头 Lambda**：`=> expr`、`x => expr`、`var x => expr`、`(x: I64, y: I64) => expr`、`(x) => { ... }`。
- **Trailing Lambda**：紧跟在调用后的 `{ ... }`（当它是唯一实参时可省略空 `()`，如 `Run { => ... }`、`Fold(0) { acc, x => ... }`）；必须包含 `=>`，支持 0 参 `{ => ... }` 与任意多参 `{ [var] x, [var] y => ... }`（不支持无箭头裸 `{ body }`）。
- 闭包自动按词法作用域捕获外层变量并由 GC 托管；禁止捕获外层 `var` 形参（`SEM074`）或栈源/形参 `Slice[T]`（`SEM077`）。

### 7.5 求值顺序

- `&&` 与 `||` 为短路求值：左侧已能决定结果时不求值右侧。
- `??`、`?.`、`?[` 为短路/惰性求值。
- `if` / `match` / `select` 仅求值命中的分支。
- 其余二元运算、函数调用实参列表、结构体字段初始化与集合字面量按源码**从左到右**顺序求值。

---

## 8. 语句与控制流

### 8.1 表达式语句与显式丢弃

- 任意**非 `Unit` 且非发散**的表达式作为独立语句（或 `Unit` 块的末尾表达式）时，禁止隐式丢弃，必须显式写 `_ = expr`（否则报 `SEM071`）。
- `let _ = expr` 为语义错误（`SEM070`）。

### 8.2 条件分支 `if`、模式匹配表达式 `is` 与已弃用的 `if let`

```ebnf
IfExpr = "if" ( "let" Pattern "=" Expr | Expr ) Block [ "else" ( IfExpr | Block ) ] .
```

- 条件表达式必须为 `Bool`（`SEM012`）。
- 作为值表达式使用时，各非发散分支须兼容同一类型（且需有 `else` 分支）。
- **模式匹配布尔表达式 `expr is Pattern`**：
  - 位于相等比较优先级（第 7.1 节优先级 5，高于 `&&` / `||`，低于 `<` / `..` / `??` / `as` / `!`），产出 `Bool` 值；右侧直接解析完整 `Pattern`（含 `|` 或模式），因此 `a is .A | .B && cond` 无歧义地等价于 `(a is (.A | .B)) && cond`。
  - **可反驳要求**：`expr is Pattern` 要求右侧为**可反驳（refutable）模式**；不可反驳模式（如 `opt is x`、`x is _`、`pair is .(a, b)`）报 `SEM010`。
  - **条件头部 `{` 消歧（Rule 1）**：在 `if`、`for`、`select` 条件头部（禁止裸写具名结构体字面量的 `suppressStructLit` 上下文），`is` 后的具名变体模式尾 `.Variant { ... }` / `Enum.Variant { ... }` 不吞并 `{`，确保 `{` 明确作为块起始；此时须使用括号包裹（如 `if (e is .Point{ x; y }) { ... }`、`if (e is .Point{ x: 1 }) && x > 0 { ... }`），或使用匿名结构体模式 `.{ ... }`。在圆括号或定界子模式内（如 `.Some(.Point{ x; y })`）以及 `match` 守卫（`pat if e is .Point{ x: 1 } => body`）中无需额外括号。
  - **流敏感真值绑定作用域**：`expr is Pattern` 引入的模式绑定一律不可变（阴影外层 `var` 时内层仍不可变），仅沿**真值路径**传播：
    1. `&&` 右侧：`a is .Some(x) && x > 0` 与链式 `a is .Some(x) && b is .Some(y) && x < y`；
    2. `if cond { ... }` 的 `then` 块（不进入 `else` / `else if`）；
    3. 条件型 `for cond { ... }` 的循环体（每轮条件求值重新绑定）；
    4. `match` 分支守卫 `pat if guard => body` 中的 `&&` 右侧及对应分支体 `body`。
  - `||` 与 `!` 仅在其操作数内部保留局部 `&&` 绑定作用域，**不向外层导出绑定**（不做否定分支假值绑定逃逸）。
  - 同一模式内、跨 `&&` 链（如 `a is .Some(x) && b is .Some(x)`）或 `match` 守卫与外层分支模式 `pat` 出现重名绑定时，一律报 `SEM010`。
- **已弃用的 `if let`（`WARN007`）**：`if let pat = expr { ... }` 已弃用并触发警告 `WARN007`（优先改用 `if expr is pat { ... }`，可由 `lin fix` 自动安全迁移）。过渡期内仍保留语义：模式绑定不可变且仅限于对应 `then` 块，且与 `for let` 一样要求使用**可反驳模式**（否则报 `SEM010`）。

### 8.3 模式匹配 `match`

```ebnf
MatchExpr = "match" Expr "{" [ MatchArm { sep MatchArm } [ sep ] ] "}" .
MatchArm  = Pattern [ "if" Expr ] "=>" Expr .
Pattern   = SinglePat { "|" SinglePat } .
SinglePat = "_"
          | [ "-" ] int_lit | str_lit | bool_lit | char_lit | byte_lit
          | ident
          | "." ident [ "(" [ PatList ] ")" | "{" [ NamedPatList ] "}" ]
          | ident "." ident [ "(" [ PatList ] ")" | "{" [ NamedPatList ] "}" ]
          | "." "(" [ TuplePatList ] ")"
          | "." "{" [ NamedPatList ] "}"
          | "[" [ SeqPatList ] "]" .
```

- 支持字面量（不支持浮点与字节串模式）、`_`、变量绑定、`|` 或模式、`if` 守卫（须为 `Bool`，`SEM012`）、嵌套枚举/元组/结构体模式与序列模式（`[a, b, ...rest]`、`[a, ...]`、`[a, ..._]`）。
- 元组与结构体模式默认严格匹配全部字段，允许末尾 `...` 忽略其余字段（`let` 不可失败解构中 `[a, b]` 仅限 `Array[T, N]`）。
- 枚举变体路径形式仅支持 `Enum.Variant` 或隐式 `.Variant`（不支持 `mod.Enum.Variant`）。
- 模式绑定保持不可变。
- `match` 必须**穷尽**（否则报 `SEM076`）；带 `if` 守卫的分支不单独计入无条件穷尽覆盖。
- 多个分支可能匹配时，按源码顺序选择第一个模式匹配且守卫为真的分支。模式绑定对该分支的守卫和结果表达式可见；守卫中由 `expr is Pattern` 产生的真值绑定同样对该分支结果表达式可见，且不得与分支模式重名（`SEM010`）。守卫为假时继续检查后续分支。
- 序列的普通元素从左至右匹配。没有 `...` 时长度必须相等。末尾 `...` 或 `..._` 忽略余项，`...rest` 绑定余项。长度取决于运行时的序列应通过 `match` 或 `is` 检查。

### 8.4 循环 `for` 与标签

```ebnf
ForExpr = [ ident ":" ] "for" ( Block
                              | "let" Pattern "=" Expr Block
                              | ident [ "," ident ] "in" Expr Block
                              | Expr Block ) .
```

- 支持无限循环 `for { ... }`、条件循环 `for cond { ... }`（`cond` 须为 `Bool`，支持 `for iter.Next() is .Some(v) { ... }` 等每轮重绑的 `is` 真值绑定）、已弃用的 `for let pat = expr { ... }`（触发 `WARN007`，可由 `lin fix` 自动安全迁移至 `for expr is pat { ... }`）与迭代器循环 `for x in iter` / `for i, v in iter`（覆盖 `List`、`Slice`、`Array`、`Set`、`Map` 与 `Iter[T]`）。
- 仅 `for` 循环支持标签 `label: for ...`。`break [label]` 与 `continue [label]` 跳转至最内层或指定标签的循环（未定义标签报 `SEM067`）。
- `match` 与 `select` 不截获 `break` / `continue`。
- `lo..hi` 不包含上界，`lo..=hi` 包含上界。迭代 `Iter[T]` 时反复调用 `Next` 取得 `?T`，遇到 `.None` 结束。`for cond { ... }`（含 `for expr is pat { ... }`）与已弃用的 `for let` 均在每轮重新求值条件/右侧表达式，第一次为假或匹配失败时结束。

### 8.5 发散控制流、`return`、`panic` 与 `recover`

- 以下语句/表达式导致控制流发散：`return [expr]`、`break [label]`、`continue [label]`、`panic expr`（要求 `expr` 为 `String`，`SEM011`），以及调用标注了 `@NoReturn` 的函数。
- 发散分支在 `if` / `match` 类型合并时自动跳过；发散语句之后的不可达代码触发警告 `WARN001`。
- `recover { ... }` 与 `recover expr` 返回 `T ! String`，捕获其内部发生的 `panic` 并将消息转为 `Err(String)`（零 GC 闭包分配，支持 `@NoGc`）。
- 禁止使用 `return` / `break` / `continue` / `try` 跳出 `recover` 边界（`SEM055`）。
- **实现限制**。当前 `wasm32-wasi` 后端没有完整实现 `recover`，即使不发生 `panic` 也可能跳过块内调用。需要恢复语义的程序应选择支持此操作的目标。

### 8.6 `defer`

- `defer expr`（包括 `defer { ... }`）在当前函数登记延迟动作。若多次执行该语句，各次登记独立保存。
- 函数正常返回或因 `panic` 跨帧展开时，按**后进先出（LIFO）**顺序确定性执行所有已压栈的 `defer`。
- 若 `defer` 内部发生 `panic`，由外层接管并继续清理余下 `defer`。
- 禁止使用 `return` / `break` / `continue` / `try` 跳出 `defer`（`SEM055`）。

在循环中，每次执行 `defer` 都会登记一次。离开本轮循环不会触发这些清理动作。下例先打印 `done`，再依次打印 `2`、`1`、`0`。若要求每轮释放资源，可将单轮工作放入单独的函数。

```lin
fun Visits() {
    for i in 0..3 {
        defer { Println("${i}") }
    }
    Println("done")
}
```

---

## 9. 并发与内存模型

### 9.1 `spawn` 与 `Task[T]`

- `spawn expr` 与 `spawn { ... }` 在新协程中并发执行表达式，返回 `Task[T]`。
- `t.Join() -> T` 等待完成并取得返回值；若任务内部发生未捕获 `panic`，在 `Join` 处重抛。
- `spawn recover { ... }` 返回 `Task[T ! String]`，将崩溃转为值。
- `spawn` 表达式建立新的任务边界。捕获遵守闭包及切片逃逸限制。创建任务本身不等待它完成，也不保证两个任务按创建顺序完成。依赖结果的代码应显式 `Join()` 或通过通道等方式同步。
- 在 `!BuildTarget.HAS_THREADS` 目标上使用 `spawn`、`select` 或 `<-` 报 `SEM065`。

### 9.2 通道 `Channel[T]`、`<-` 与 `select`

- `Channel[T]`、`Sender[T]`、`Receiver[T]` 为内部持有 GC 堆成员的轻量值句柄，赋值与传参呈引用语义。
- **阻塞收发**：
  - 接收：`<-rx` 返回 `?T`（通道关闭且无数据时返回 `None`）。
  - 发送：`tx <- val` 返回 `Unit ! ChanSendError`。
- **非阻塞操作与关闭**：`TryRecv`、`TrySend` 与幂等 `Close`。
- `Close` 终止后续成功发送。已经缓冲的元素仍可接收，耗尽后接收得到 `.None`。通过 `Split()` 可将同一通道的发送和接收能力分别交给 `Sender[T]` 和 `Receiver[T]`。容量有限时，若生产者等待空位，消费者又在读取前等待生产者结束，则双方可能永远无法继续。
- **多路选择 `select`**：

```ebnf
SelectExpr = "select" "{" SelectArm { sep SelectArm } [ sep ] "}" .
SelectArm  = "_" Block
           | [ "let" Pattern "=" ] ( "<-" Expr | Expr "<-" Expr ) [ "if" Expr ] Block .
```

  - `select` 分支**不使用 `=>`**，分支体必须为 `{ ... }` 块；`_` 为可选默认分支（最多 1 个且禁止带 `if` 守卫）。空 `select` 或多个 `_` 报 `SEM060`。
  - 多个就绪分支时任选其一执行；无就绪分支且无 `_` 时阻塞等待。

### 9.3 GC 保活、`fixed` 与 `Slice[T]` 逃逸规则

- **非移动追踪式 GC**：托管对象地址在存活期间不发生移动（不做并发搬迁压缩）。
- **回收与资源**。原生运行时支持并发标记。WASM32 与 JS 的托管运行时支持增量回收。回收算法、工作量与回收时刻不构成程序可依赖的同步操作。非托管内存、文件描述符和外部句柄仍由持有者显式释放。
- **`fixed` 保活作用域**：`fixed (a, b, ...) { ... }` 与 `fixed (a, b, ...) expr` 为词法级 GC 根保活边界，确保目标对象在离开作用域（含嵌套同步调用期间，不含内层新建闭包或 `spawn`）前不被回收。`fixed` 不改变变量类型，零堆分配，满足 `@NoGc`。
  - 目标必须包含 GC 托管存储（`^T`、`String`、`StringBuilder`、`Slice[T]`、`List`、`Map`、`Set`、`Channel`/`Sender`/`Receiver`、`Task`、`Mutex`、函数/闭包、`dyn` 或含上述字段的复合类型），否则报 `SEM010`。
  - 允许直接 `fixed (slice)` 并在块内配合 `unsafe slice.AsPtr()` 零拷贝获取底层指针：GC 将 `Slice[T].ptr` 视为内部指针追踪并保活其所属堆对象（空切片或指向栈/静态区的切片同样合法；通过裸指针写入只读底层存储仍属 UB）。
  - `fixed` 按变量与成员路径精确跟踪：调用 `x.AsPtr()` 时要求 `x` 本身或其宿主（如 `fixed (obj)` 覆盖 `obj.buf`、`fixed (list)` 覆盖 `list[i]`）位于当前 `fixed` 作用域内；未固定的其他变量或临时表达式一律报 `SEM040`。
  - 保活不会复制、转移或延长外部资源的所有权。原始地址交给异步操作后，先前调用的 `fixed` 不能为稍后的回调提供保活保证。
- **`Slice[T]` 栈源逃逸规则（`SEM077`）**：
  - 来自 `Slice[T]` 字面量、非 `^T` 栈 `Array[T, N]` 的切片/`AsSlice()`、或经由复合字面量/`?.`/`??`/`try`/分支/调用传播的切片标记为**栈源切片**。
  - **栈源切片**禁止逃逸至返回值、结构体/枚举/元组字面量、字段/下标/`*p`/全局赋值、`box`、通道、堆容器、闭包或 `spawn`。
  - **非 `var` 形参切片**允许作为函数返回值（由调用方保证底层存储存活），但禁止逃逸至堆容器、字段/下标/`*p`/全局赋值、`box`、通道、闭包或 `spawn`。

### 9.4 原子操作与数据竞争边界

- `core.atomic` 提供 `Bool`、`I32`、`U32`、`I64`、`U64`、`Ptr[T]` 与 `Fence()`，支持内部可变性与跨线程同步。
- 模块顶层安全全局懒初始化使用 `std.sync.Once[T]` / `Lazy[T]`（方法接收者为 `self`）；`@NoGc`/裸机多核场景使用 `core.sync.{SpinLock, OnceFlag}`（内嵌原地原子单元，变更方法与 `OnceFlag.Abort` 保持 `var self`，严禁构造后按值拷贝，推荐 `TryBegin` 后立即 `defer { once.Abort() }`）；普通全局可变状态必须声明为 `unsafe var`（或加 `@ThreadLocal` 隔离到单协程/线程）。
- 多个并发任务在无同步（通道、`Mutex`、`SpinLock`、原子操作）的情况下对同一内存位置同时访问且至少一方为写入，构成数据竞争；在 `unsafe` 或共享可变裸内存中触发数据竞争属于未定义行为。

---

## 10. 不安全代码、FFI 与底层模式

### 10.1 `unsafe` 边界与 `unsafe fun`

- `unsafe { ... }` 与 `unsafe expr` 开启不安全上下文。
- 文件级 `@file:Unsafe`、函数级 `@Unsafe` 与包级 `lin.toml` `unsafe = true` 令内部函数体默认处于 `unsafe` 上下文，**不改变对外 API 的安全契约**（调用 `pub fun` 仍安全，调用 `pub unsafe fun` 仍须显式 `unsafe`）；三者仅豁免函数/方法体内的 `unsafe { ... }` 块，**不豁免声明侧的 `unsafe fun` 或 `unsafe var`**（模块顶层可变全局仍须声明为 `unsafe var`，否则报 `SYN004`）。
- **`unsafe fun`（及 `pub unsafe fun`）** 声明带有前置契约的不安全函数：调用点必须在 `unsafe` 内；**其函数体内部不会自动开启 `unsafe`**，仍须显式使用 `unsafe` 包裹具体危险操作。
- 以下操作必须在 `unsafe` 内执行（否则报 `SEM040`）：
  - 调用 `unsafe fun`、`@Extern` 函数、`CFunc[F]` 值，以及 `asm` / `core.mem.VolatileRead` / `core.mem.VolatileWrite` / `core.hint.Unreachable` / `Char.FromCodeUnchecked`；
  - 读写模块顶层 `unsafe var`；
  - 一元取址 `&lvalue`（禁止对顶层函数使用，亦禁止绕过 `fixed` 对托管堆对象字段/元素取址）；
  - 裸指针解引用 `*p`、自动解引用 `p.field` / `p.Method()`、下标 `p[i]`、指针算术 `p + n` / `p - n` / `p1 - p2 -> ISize`（禁止用于 `*Unit` / `*CVoid`）；
  - 调用 `.AsPtr()`（`^T` / `String` / `List[T]` / `Slice[T]` 及位于托管堆上的 `Array[T, N]` 须同时位于 `fixed` 内）；
  - 调用 `List[T].SetLen(newLen)`（满足 `@NoGc`，且元素类型 `T` 禁止含 GC 托管指针，否则报 `SEM041`；运行期越界 `newLen < 0 || newLen > cap` 触发 `panic`）。

### 10.2 未定义行为（UB）清单

以下行为触发未定义行为（仅可能发生在 `unsafe` 操作违反前置条件时）：

- 解引用空指针、悬垂指针、未对齐指针或越界裸指针；
- 违反 `@Extern` 或 `unsafe fun` 的调用前置契约；
- 释放非由对应分配器分配的指针，或重复释放；
- 在未处于有效 `fixed` 保活期时通过 `.AsPtr()` 获得的裸指针访问已被回收的托管对象；
- 将非合法 Unicode 标量传入 `Char.FromCodeUnchecked`；
- 通过 `unsafe` 写入只读静态区（如 `String` / `b"..."` 字面量底层的 `.rodata`）；
- 通过 `unsafe` 或裸指针构造非法 `Bool` / `enum` 判别值并交由安全代码匹配。

### 10.3 C FFI 与 FFI-safe 类型

- `@Extern("symbol", lib: "...", abi: "...", blocking: false)` 声明外部 C 符号、可选系统链接库、可选调用约定（`abi` 支持 `""` / `"c"` 默认目标 C ABI，以及 `x86_64` 下的跨 ABI `"win64"` / `"sysv64"`；未知 `abi` 报 `SEM044`，非 `x86_64` 使用 `"win64"` / `"sysv64"` 报 `SEM065`）与可选阻塞标记（`blocking: true` 自动在调用外围包一层 `lin_nat_gc_enter_blocking`/`exit_blocking` 以免阻塞 STW 与饥饿 `P`，并保存/恢复整型与浮点参数及返回值，`blocking: false` 显式关闭；仅可用于不超过 6 个非变参形参、默认目标 C ABI 的函数/方法，置于 `GlobalVar`、C 变参、超过 6 个参数或显式跨 ABI 报 `SEM047`）；默认隐含 `@NoGc` 与调用点 `unsafe`。
- `@Export("symbol", abi: "...")` 导出 C 可见符号（符号名须为纯 ASCII 字符，`abi` 规则同 `@Extern`）；禁止用于泛型函数、`def` 方法、无函数体函数，且禁止与 `@Extern` 共用（`SEM060`）。
- `@ReprC` 应用于 `struct`（要求全部字段 FFI-safe）与无载荷 `enum(Int)`（要求显式声明 64 位及以内整数底层类型），否则报 `SEM042`。
- **FFI-safe 类型**：64 位及以内固定宽整数（`I8`–`I64`、`U8`–`U64`）/`ISize`/`USize`/`core.ffi` C 整数、`F32`/`F64`、`Bool`、`Unit`/`CVoid`、`*T`、`?*T`、`CFunc[F]`、`?CFunc[F]`、`@ReprC struct`、`@ReprC enum(Int)`（如 `std.ffi.GcHandle`）、以及元素为 FFI-safe 的 `Array[T, N]`。**`F16`、`I128` 与 `U128` 不属于 FFI-safe 类型**（因各 C 编译器与平台对 `_Float16`/`__fp16` 与 `__int128` 的寄存器传递约定不统一）：跨 FFI 边界须显式转换为 `U16` 位模式（`ToBits`/`FromBits`）、`@ReprC struct { lo: U64; hi: U64 }`（`FromParts`/`Low`/`High`）或传指针 `*F16`/`*I128`/`*U128`。非 FFI-safe 类型出现在 `@Extern`/`@Export` 签名、C 变参或导出全局中报 `SEM043`（置于 `@ReprC struct` 字段报 `SEM042`）。
- **Apple ARM64 C 变参**。在 `aarch64-macos` 和 `aarch64-ios` 上，最后一个固定形参之后的变参通过栈传递。将 `open` 等变参符号强转为固定参数的 `CFunc[F]` 不会得到正确的目标调用约定。必须显式使用含 `, ...` 的 `@Extern` 声明或具有匹配固定签名的封装。

### 10.4 内嵌汇编与裸机布局原语

- 内嵌汇编使用独立硬关键字语法 `asm [(items...)] { ... }`：`{ ... }` 为花括号平衡原始文本，换行或 `;` 分隔，支持 `//` 注释，默认 `volatile`，须在 `unsafe` 内（`SEM040`），满足 `@NoGc`，跨平台 `@When` 分支中的非目标架构语法不触发词法错误。括号内支持逗号分隔的操作数（输入 `x`、读写 `var x`、输出 `out x`，须为整数/`Bool`/`Char`/指针/`CFunc` 类型，读写与输出须为 `var` 可变绑定 `SEM016`，在模板中以 `${x}` 占位符绑定至物理寄存器）、clobber 字符串（`"memory"`、`"cc"` 与架构寄存器名；x86_64 亦识别 16/8 位子寄存器别名如 `"al"`/`"ax"`/`"dx"` 并映射至所属 64 位 GPR）以及选项 `.Pure`（不可与 `"memory"` 组合 `SEM044`）与 `.NoReturn`（发散表达式，可满足 `@NoReturn` 函数）。按受控指令表直接发射原生机器码（含屏障/系统指令、x86_64/ARM64/RV64/LA64 常用寄存器、移位、计时与访存指令及 `.byte`/`.hword`/`.word` 原始编码；MCU 裸机后端 `riscv32-none`/`riscv64-none`/`thumbv7em-none` 当前支持无寄存器操作数的指令与原始编码；不支持的汇编文本或操作数在编译期报 `BE002`）：
  - **x86_64 系统、特权与端口 I/O 指令集（严格标准 Intel 语法）**：
    - 无操作数系统/标志指令：`rdmsr`、`wrmsr`、`swapgs`、`iretq`、`sysretq`、`retfq`、`pushfq`、`popfq`、`cld`、`std`；
    - 描述符表/TLB/TSS：`lgdt [base ± imm]`、`sgdt [base ± imm]`、`lidt [base ± imm]`、`sidt [base ± imm]`、`invlpg [base ± imm]`、`ltr reg`、`str reg`（`ltr`/`str` 接受 16 位 `ax..r15w` 与 64 位 `rax..r15` 寄存器名）；
    - 控制与段寄存器：`mov reg, cr0/cr2/cr3/cr4/cr8`、`mov cr0/cr2/cr3/cr4/cr8, reg`、`mov ds/es/fs/gs/ss, reg` 与 `mov reg, cs/ds/es/fs/gs/ss`（显式拒绝非法 `mov cs, reg` 并报 `BE002`）；
    - 端口 I/O：`in al/ax/eax, dx`、`out dx, al/ax/eax`；
    - 偏移与段前缀访存（仅接受规范 Intel 语法，非标准 `[gs:...]` / `[fs:...]` 报 `BE002`）：`mov reg, [base ± imm]` / `mov [base ± imm], reg`、`mov reg, gs:[imm]` / `mov gs:[imm], reg`、`mov reg, fs:[imm]` / `mov fs:[imm], reg`、`mov reg, gs:[base ± imm]` / `mov gs:[base ± imm], reg`、`mov reg, fs:[base ± imm]` / `mov fs:[base ± imm], reg`（偏移量须在有符号 32 位范围内）；
    - 间接控制流与有效地址计算：`call reg`、`jmp reg`（仅接受 64 位 GPR `rax..r15`，16 位寄存器报 `BE002`），以及 `lea reg, [rip ± imm]`、`lea reg, [base ± imm]`（偏移量须在有符号 32 位范围内；`lea` 显式拒绝 `gs:`/`fs:` 段前缀并报 `BE002`）；
    - FPU/SSE 上下文保存与恢复：`fxsave`、`fxrstor`、`fxsave64`、`fxrstor64`，接受内存操作数 `[base ± imm]` 以及段前缀寻址 `gs:[imm]`、`fs:[imm]`、`gs:[base ± imm]`、`fs:[base ± imm]`（偏移量须在有符号 32 位范围内；显式拒绝寄存器操作数并报 `BE002`）。
- `SizeOf[T]()`、`AlignOf[T]()`、`OffsetOf[T]("field") -> I64` 与 `TypeId[T]() -> U64` 为安全、`@NoGc` 的编译期布局与类型标识原语（`TypeName[T]() -> String` 返回类型名称字符串）。
- `core.mem.VolatileRead` / `core.mem.VolatileWrite` 提供易失访存原语（须在 `unsafe` 内调用）。
- `@Align(N)`（`N` 为正 2 的幂，`SEM065`）控制 `struct` 与全局变量对齐；`@Section(".name")`（须以 `.` 开头，`SEM065`）控制段放置；`@Used` 禁止 DCE 裁剪未直接引用的函数/方法/全局变量；`@Packed` 取消 `struct` 字段间 padding 并将默认对齐设为 1（对其未对齐字段取址后通过常规裸指针直接解引用属于 UB，须改用 `core.mem.ReadUnaligned`/`WriteUnaligned`）；`@Union` 声明无标签联合体 `struct`（所有字段偏移为 0、禁止包含 GC 指针或零字段 `SEM042`、字面量最多初始化 1 个字段、不支持 `==`/`!=`、读取字段须在 `unsafe` 内 `SEM040`，写入字段安全）；`@Interrupt("vector")`（`vector` 为 `String`，非法向量名报 `BE006`）声明隐含 `@NoGc` 的裸机中断处理函数（`SEM066`），覆盖全部 6 个裸机架构：
  - 全架构支持自由函数签名 `() -> Unit`；`x86_64`（`x86_64-none` / `x86_64-uefi`）额外允许 `(frame: *U64) -> Unit` 与 `(frame: *U64, errCode: U64) -> Unit`；
  - `x86_64`：无错误码向量（`""`/`"default"`/`"irq"`/`"DE"`/`"DB"`/`"NMI"`/`"BP"`/`"OF"`/`"BR"`/`"UD"`/`"NM"`/`"MF"`/`"XM"`/`"XF"`/`"VE"` 及非错误码编号 `"0"`..`"255"`）保存全部 15 个 GPR（`RAX..R15`）、执行 `cld` 并强对齐 16B 栈后以 `iretq` 返回；有错误码向量（`"error_code"`/`"DF"`/`"TS"`/`"NP"`/`"SS"`/`"GP"`/`"PF"`/`"AC"`/`"CP"`/`"SX"` 及 `"8"`/`"10"`/`"11"`/`"12"`/`"13"`/`"14"`/`"17"`/`"21"`/`"29"`）恢复 GPR 后自动 `add rsp, 8` 再 `iretq`；强制禁用隐式 SSE/AVX（未开 `--soft-float` 时体内显式浮点/SIMD 报 `BE008`）；
  - `aarch64`（`""`/`"default"`/`"sync"`/`"irq"`/`"fiq"`/`"serror"`）：保存调用者保存 GPR（纯整数 ISR 零 FP/NEON 指令，安全兼容 `CPACR_EL1.FPEN=0`），以 `eret` 返回；
  - `loongarch64`（`""`/`"default"`/`"irq"`/`"exception"`）：保存全部调用者保存 GPR（纯整数 ISR 零 FP/LSX 指令，安全兼容 `EUEN.FPE=0`），以 `ertn` 返回；
  - `riscv64` / `riscv32`（`mret` / `sret`）与 `thumbv7em`（Cortex-M 硬件异常压栈与向量表，如 `@Interrupt("SysTick")`、`@Interrupt("IRQ0")`）。
- `core.mem`（零导入叶子模块）提供 `Copy`/`Move`/`Set`/`Zero`/`Equal`（基于 8 字节 `U64` 字循环）、`CheckedAlignUp`/`IsPowerOfTwo`，以及 `unsafe` 底层原语：`Uninit[T]()`（跳过栈槽清零，禁止含 GC 指针的类型 `SEM041`，读取未写字节属 UB）、`BitCast[To, From](val)`（编译期校验 `To` 与 `From` 等宽 `SEM010`）、`ReadUnaligned[T](ptr)` 与 `WriteUnaligned[T](ptr, val)`（按字节读写，适用于未对齐地址或 `@Packed` 字段）。
- `core.hint.Unreachable()` 须在 `unsafe` 内调用（`SEM040`），语义上视为发散表达式（可满足 `@NoReturn` 与分支收敛），降级为 `IrTerm.Unreachable`；实际执行到 `Unreachable()` 属于 UB。

### 10.5 `@NoGc` 与 `bare` 无运行时模式

- **`@NoGc`（`SEM041`）**：函数/方法级 `@NoGc` 与文件级 `@file:NoGc`（`@Bare`、`@PanicHandler`、`@Interrupt`、`@Naked`、`@Extern` 自动隐含）禁止在函数体内触发 GC 堆分配或调用未标 `@NoGc` 的函数/方法：
  - 禁止触发托管分配的操作，包括 `box`、捕获闭包、`spawn`、字符串拼接和插值、GC 集合字面量、需要装箱的动态分派转换，以及调用不满足 `@NoGc` 的接口。
  - 可用值类型 `?T` 和 `T ! E`、静态泛型、`match`、`try`、`defer`、定长数组、切片及满足约束的 `core` 函数。`@NoGc` 不排除显式非托管分配。需要额外检查分配、阻塞或不安全调用时，见第 11.6 节。
- **无运行时构建**。`bare = true`、`--bare`、`@file:Bare` 或裸机目标（`*-none` 非 `wasm32`/`js`、`*-uefi`）禁用 GC 与调度器，函数按 `@NoGc` 检查。`bare` 模式（`BuildTarget.IS_BARE == true` 或 `@file:Bare`）在编译期禁止导入 `std` / `std.*`（直接报 `SEM065`，应改用 `core.*`），依赖宿主运行时的内建操作（例如 `Println`）同样报 `SEM065`。双模库可通过 `@file:When(!BuildTarget.IS_BARE)` 隔离托管实现；条件编译后仍参与构建的代码须满足当前目标约束，未隔离的 GC 操作或 `import std.*` 仍然报错。
- 以目标的能力位判定运行时可用性。`wasm32-none` 和 `js-none` 的默认构建有托管运行时（`BuildTarget.IS_BARE == false`），允许正常导入 `std.*`，不应仅凭名称后缀推断 `bare`（显式传 `--bare` 时同样进入 `bare` 模式并禁止 `import std.*`）。无运行时固件和 UEFI 入口见第 12.1 节。
- **`x86_64` 裸机内核安全与 `--soft-float`**：`x86_64-none` 与 `x86_64-uefi` 默认严格禁止 Red Zone（`[rsp - disp]`）访问、关闭 Windows 风格的 `>= 1536` 字节栈探针循环，并在内存拷贝/清零路径中禁用隐式 SSE/AVX（改用纯 GPR 循环），使纯整数内核在未开启 FPU/SSE（`CR0.TS=1`）时零 `#NM`/`#UD` 风险；启用 `--soft-float` 后（与 `riscv64-none` / `riscv32-none` / `thumbv7em-none` 一致），标量 `F32`/`F64` 传参、返回、算术、比较、取负与转换全程经 GPR 走软件 IEEE-754 实现且发射 0 条 XMM/YMM/VEX/EVEX 指令（不支持的硬件 SIMD/浮点原语报 `BE008`）。

---

## 11. 注解、条件编译与元编程

### 11.1 注解语法与自定义 `@Attribute`

```ebnf
Attr     = "@" [ ident "." ] ident [ "(" [ AttrArgs ] ")" ] .
FileAttr = "@" "file" ":" [ ident "." ] ident [ "(" [ AttrArgs ] ")" ] .
AttrArgs = AttrArg { "," AttrArg } [ "," ] .
AttrArg  = [ ident ":" ] Expr .
```

- 支持 `@Attr { decl1; decl2 }` 注解组（展开并继承至组内各顶层声明）。
- 文件级注解须位于导入和声明之前。`@file:NoGc`、`@file:Bare`、`@file:Unsafe`、`@file:Suppress`、`@file:HotUpdate` 与 `@file:When` 分别向文件的相关声明传播约束或控制整个文件是否参与编译。
- 注解实参支持位置参数与具名参数，且必须为编译期常量（未定义报 `SEM046`，实参非法报 `SEM047`，目标位置不合法报 `SEM068`，不可重复时重复使用报 `SEM069`）。
- 使用 `@Attribute` 标注 `struct` 可定义自定义注解（`Attribute` 为内置 `struct`，可选字段 `targets: Slice[AttrTarget] = [.All]`、`allowMultiple: Bool = false`，例如 `@Attribute(targets: [.Func])`）；自定义注解的字段仅允许编译期常量标量、`String`、无载荷 `enum` 或上述类型的常量切片（`SEM045`），支持字段默认值区分必填/可选。
- `AttrTarget` 枚举成员：`All`、`Struct`、`Enum`、`Trait`、`Def`、`Func`、`Method`、`Field`、`Const`、`GlobalVar`、`TypeAlias`、`Param`。

### 11.2 语言、库与工具识别的注解

下表包含编译器识别的注解以及需要导入对应模块的 `serde` 和 `audit` 注解。所在位置、可重复性和生效阶段分别检查。

| 注解 | 允许目标 | 可重复 | 说明 |
|---|---|:---:|---|
| `@Attribute(targets, allowMultiple)` | `Struct` | 否 | 定义自定义注解类型 |
| `@Test` | `Func` | 否 | 标记测试函数（无参或 `^testing.Test`） |
| `@Bench` | `Func` | 否 | 标记基准测试函数（无参或 `^testing.Bench`） |
| `@Fuzz` | `Func` | 否 | 标记模糊测试函数（`^testing.Fuzz`；`lin test` 默认重放种子，`lin fuzz` 覆盖率引导模糊测试） |
| `@NoGc` | `Func`, `Method`（及 `@file:`） | 否 | 禁止 GC 堆分配 |
| `@Bare` | `Func`, `Method`（及 `@file:`） | 否 | 裸跑无运行时，隐含 `@NoGc` |
| `@Unsafe` | `Func`, `Method`（及 `@file:`） | 否 | 函数体默认处于 `unsafe` 上下文 |
| `@PanicHandler` | `Func` | 否 | 全局唯一未捕获崩溃接管（`()` 或 `(String)` -> `Unit`），隐含 `@NoGc` |
| `@NoReturn` | `Func`, `Method` | 否 | 永不返回（返回 `Unit` `SEM053`，全路径发散 `SEM054`） |
| `@Inline(enable: Bool = true)` | `Func`, `Method` | 否 | 内联提示/禁止 |
| `@Cold` | `Func`, `Method` | 否 | 冷路径提示（默认抑制内联，与 `@Inline` 对称） |
| `@TailRec` | `Func`, `Method` | 否 | 强制自尾递归优化：语义期校验全部自调用均在尾位置且不含 `var` 参数与 `defer`/`recover`（否则报 `SEM066`），即使 `--opt=none` 也在 IR 阶段消除为 O(1) 栈空间循环 |
| `@HotUpdate` | `Func`, `Method`（及 `@file:`） | 否 | 在启用热更新的构建中标记函数、方法或文件。也可在包清单中统一选择 |
| `@Weak` | `Func`, `Method`, `GlobalVar` | 否 | 弱符号（ELF32/ELF64 裸机 `.symtab`、ELF64 `.dynsym` 与静态库 `.a` 发射 `STB_WEAK`；PE/Mach-O/WASM/JS 当前保留为元数据） |
| `@Deprecated(message: String = "", replace: String = "", since: String = "", errorSince: String = "", level: DeprecationLevel = .Warning)` | `Struct`, `Enum`, `Trait`, `Func`, `Method`, `Field`, `Const`, `GlobalVar`, `TypeAlias` | 否 | 废弃标记：默认触发 `WARN003`（附迁移建议 `help`），若 `level: .Error` 或声明包/标准库版本达到 `errorSince`（SemVer 校验）则升级为编译错误 `SEM079` |
| `@Export(symbol: String = "", abi: String = "")` | `Func`, `Method`, `GlobalVar` | 否 | 导出 C ABI 符号，可选 `"c"` / `"win64"` / `"sysv64"` 调用约定（`SEM060` / `SEM044` / `SEM065`） |
| `@Extern(symbol: String = "", lib: String = "", abi: String = "", blocking: Bool = false)` | `Func`, `Method`, `GlobalVar` | 否 | 声明外部 C 符号、链接库、可选调用约定与可选阻塞标记（`blocking: true` 仅限默认 C ABI、≤6 参数的非变参函数/方法），隐含 `@NoGc` 与调用点 `unsafe` |
| `@ThreadLocal` | `GlobalVar` | 否 | 仅限模块顶层 `unsafe var`（`SEM046`） |
| `@Interrupt(vector: String = "")` | `Func` | 否 | 6 架构裸机中断处理函数（全架构 `() -> Unit`，`x86_64` 另允许 `(frame: *U64) -> Unit` / `(frame: *U64, errCode: U64) -> Unit`），隐含 `@NoGc`（`SEM066` / `BE006`） |
| `@Naked` | `Func`, `Method` | 否 | 裸函数（隐含 `@NoGc` 与 `@Unsafe`、零序言/尾声/隐式 `ret`、仅允许单 `asm { ... }` 块 `SEM066`，可组合 `@Section`） |
| `@Align(bytes: I64)` | `Struct`, `GlobalVar` | 否 | 显式对齐字节数（正 2 的幂，`SEM065`） |
| `@Section(name: String)` | `Func`, `GlobalVar` | 否 | 指定输出段名（须以 `.` 开头，`SEM065`） |
| `@Used` | `Func`, `Method`, `GlobalVar` | 否 | 禁止 DCE 裁剪未直接引用的符号 |
| `@Packed` | `Struct` | 否 | 取消字段间 padding（对齐为 1；未对齐字段读写须用 `ReadUnaligned`/`WriteUnaligned`） |
| `@Union` | `Struct` | 否 | 无标签联合体（禁止 GC 指针 `SEM042`，读取字段须 `unsafe` `SEM040`） |
| `@Embed(path: String, optional: Bool = false)` | `Const` | 否 | 编译期资源嵌入（`SEM065`） |
| `@BuildParam(name: String)` | `Const` | 否 | 编译期参数注入（`CLI -P/--param` > `lin.toml [params]` > 代码默认值；省略 `=` 时必填，`SEM065`） |
| `@Suppress(codes: Slice[String])` | `Struct`, `Enum`, `Trait`, `Def`, `Func`, `Method`, `Const`, `GlobalVar`, `TypeAlias`（及 `@file:`） | **是** | 局部抑制指定警告码（仅接受 Warning 级诊断码如 `WARN001`–`WARN007`、`AUD005`，传 Error 码或未知码报 `SEM047`） |
| `@GlobalAllocator` | `GlobalVar` | 否 | 指定全局非托管分配器（类型须实现 `core.alloc.Allocator` 且方法全为 `@NoGc`，最多声明一处，`SEM064`；链接期以强符号覆写默认 `@Weak` 实现） |
| `@When(cond: Bool)` | `Struct`, `Enum`, `Trait`, `Def`, `Func`, `Method`, `Const`, `GlobalVar`, `TypeAlias`（及 `@file:`） | **是** | 条件编译剪枝 |
| `@ReprC` | `Struct`, `Enum` | 否 | C ABI 兼容布局（`SEM042`） |
| `@Intrinsic` | `Struct`, `Enum`, `Func`, `Method` | 否 | 编译器内建声明，仅限 `core`/`std`（`SEM078`） |
| `@Derive(traits: Slice[DeriveTrait])` | `Struct`, `Enum` | 否 | 编译期自动派生 `.Ord` 与/或 `.ToString`（字段或载荷不满足对应 Trait 时报 `SEM061`） |
| `@serde.Serializable(renameAll: Naming = .None, denyUnknown: Bool = false)` | `Struct`, `Enum` | 否 | `std.serde` 序列化 Source Generator 标记（生成目标模块内 `serde.Serialize`/`Deserialize`，配合 `@serde.Field`） |
| `@serde.Field(rename, skip, skipIfNone, default)` | `Field` | 否 | 指定外部字段名、忽略字段、编码时省略空选项或启用缺失字段默认值。`rename` 默认为空串，其余为布尔值，默认均为 `false` |
| `@audit.NoAlloc` | `Func`, `Method` | 否 | `core.audit` / `lin audit` 调用图审计契约：禁止可达 GC/非托管堆分配及未背书 `@Extern` / 间接调用（`AUD001`，不参与签名染色） |
| `@audit.NoBlocking` | `Func`, `Method` | 否 | `core.audit` / `lin audit` 调用图审计契约：禁止可达阻塞原语及 `@Extern(..., blocking: true)`（`AUD002`） |
| `@audit.NoUnsafe(transitive: Bool = false)` | `Func`, `Method` | 否 | `core.audit` / `lin audit` 契约：禁止自身（及 `transitive: true` 时的非 `core`/`std` 可达函数）包含 `unsafe` / `@Extern`（`AUD003`） |
| `@audit.Trust(noAlloc: Bool = false, noBlocking: Bool = false, reason: String = "")` | `Func`, `Method` | 否 | `core.audit` 显式背书边界（计入 `lin audit` 报告清单；空 `reason` 报警告 `AUD005`） |

### 11.3 条件编译 `@When` 与 `BuildTarget`

`@When(cond)` 在语义分析前按原生编译期布尔表达式进行线性剪枝（先于 `SEM062` 唯一性校验）。引用被 `@When` 裁剪的模块或符号报 `SEM065`（附带所需条件）。

`BuildTarget` 编译期常量（用法示例：`@When(BuildTarget.OS == .Windows || BuildTarget.IS_UNIX)`、`@When(BuildTarget.MODE == .Test && BuildTarget.HAS_THREADS)`）：

| 常量 | 类型 | 可选值 / 说明 |
|---|---|---|
| `BuildTarget.MODE` | `BuildMode` | `.Normal`（普通构建）、`.Test`（测试）、`.Bench`（基准测试）、`.Fuzz`（模糊测试） |
| `BuildTarget.OS` | `TargetOS` | `.Windows`、`.Linux`、`.MacOS`、`.FreeBSD`、`.NetBSD`、`.Android`、`.Ohos`、`.Ios`、`.IosSim`、`.Wasi`、`.Custom`、`.None`（匹配 `*-none` 无 OS 目标）、`.Uefi` |
| `BuildTarget.ARCH` | `TargetArch` | `.X86_64`、`.AArch64`、`.Wasm32`、`.RiscV32`、`.RiscV64`、`.LoongArch64`、`.Thumbv7em`、`.Js` |
| `BuildTarget.POINTER_WIDTH` | `I64` | 目标指针位宽（`32` 或 `64`） |
| `BuildTarget.IS_UNIX` | `Bool` | 是否为类 Unix 目标 |
| `BuildTarget.IS_TEST` | `Bool` | 在 `.Test`、`.Bench` 和 `.Fuzz` 模式下为 `true`，在 `.Normal` 下为 `false` |
| `BuildTarget.IS_BARE` | `Bool` | 是否处于 `bare` 无运行时/裸机模式（与 `--bare` / `*-none`（非 `wasm32`/`js`） / `*-uefi` 一致） |
| `BuildTarget.HAS_FS` | `Bool` | 能力位：是否具备文件系统 |
| `BuildTarget.HAS_PROCESS` | `Bool` | 能力位：是否具备进程 / 环境变量 |
| `BuildTarget.HAS_NET` | `Bool` | 能力位：是否具备网络套接字 |
| `BuildTarget.HAS_THREADS` | `Bool` | 能力位：是否具备多线程 |
| `BuildTarget.Param(name: String)` | `String` | 读取编译期参数字符串值（未传为 `""`，可参与 `@When` 比较） |
| `BuildTarget.ParamBool(name: String)` | `Bool` | 读取编译期布尔参数（`true`/`1` 为真，未传或 `false`/`0` 为假） |
| `BuildTarget.ParamInt(name: String)` | `I64` | 读取编译期整型参数（未传为 `0`，可参与 `@When` 比较） |
| `BuildTarget.Feature(name: String)` | `Bool` | 检查当前包的已启用功能，见第 3.3 节 |

编译期条件可以使用这些值。文件级条件可用于保护整个文件的导入。用 `@When` 排除的声明不参与同一目标的重名检查。例如下列两个实现对任一线程能力值互斥。

```lin
@When(BuildTarget.HAS_THREADS)
fun Mode() -> String { "parallel" }

@When(!BuildTarget.HAS_THREADS)
fun Mode() -> String { "serial" }
```

#### 11.3.1 `@When(!BuildTarget.IS_BARE)` 的适用范围

`bare` 模式（`BuildTarget.IS_BARE == true` 或 `@file:Bare`）在编译器入口直接禁止 `import std.*`（报 `SEM065`，应改用 `core.*`），因此 `std/` 自身**无需**书写任何 `!BuildTarget.IS_BARE` 门控。`@When(!BuildTarget.IS_BARE)` 仅用于同时支持 `bare` 与托管模式的第三方双模库、`core/`、`runtime/` 或双模测试，且被门控代码**唯一**依赖的运行时能力是 GC 托管堆本身（不涉及文件、网络、进程或线程）。

1. **普通应用与 `std/` 免标**：常规托管应用、CLI、服务端与 `std/` 均不在 `bare` 下编译，无需添加 `!BuildTarget.IS_BARE`（仅双模库、`core/`、`runtime/` 与双模测试需要）。
2. **最小能力原则**：禁止将 `!BuildTarget.IS_BARE` 与 `BuildTarget.HAS_{FS,NET,PROCESS,THREADS}` 组合书写（`IS_BARE == true` 时上述四项恒为 `false`，直接写最小能力位即可）。
3. **不混同 OS / 线程能力**：`wasm32-none`、`js-none` 与 `*-custom` 同样满足 `!BuildTarget.IS_BARE`，但并不具备文件、网络或多线程能力。
4. **核心零 GC、外壳隔离**：纯算法与底层原语应保持零 GC 且不加 `@When`，仅将依赖托管堆分配的适配外壳隔离在 `!BuildTarget.IS_BARE` 下。
5. **优先文件级拆分**：双模库优先使用独立的 `*_gc.lin` 文件加 `@file:When(!BuildTarget.IS_BARE)`，避免在业务文件中散落大量函数级门控。

| 场景 | 推荐门控 | 反模式（禁止） |
|---|---|---|
| 纯值 / 裸指针 / 切片算法（无 GC 分配） | 无需 `@When` | `@When(!BuildTarget.IS_BARE)` |
| 仅需 GC 堆（`String`/`List`/`Map`/`^T`），无 OS 调用 | `@file:When(!BuildTarget.IS_BARE)` | `@When(BuildTarget.OS != .None)` |
| 文件 / 网络 / 进程 / `spawn` 线程 | 仅写 `HAS_FS` / `HAS_NET` / `HAS_PROCESS` / `HAS_THREADS` | `!BuildTarget.IS_BARE && BuildTarget.HAS_FS` |
| 仅裸机（`@PanicHandler` / 启动入口 / 无运行时回退） | `@When(BuildTarget.IS_BARE)` | `@When(!BuildTarget.HAS_THREADS)` |

### 11.4 编译期资源嵌入 `@Embed` 与构建参数 `@BuildParam`

`@BuildParam("key")` 用于顶层 `const`（支持 `String`、`Bool` 及 `I8`/`I16`/`I32`/`I64`/`ISize`/`U8`/`U16`/`U32`/`U64`/`USize`），优先级为 **`CLI -P/--param` > `lin.toml [params]` > 代码默认值**；省略 `=` 初始值表示必填项（未提供或类型/范围非法报 `SEM065`）。CLI 通过 `-P k=v`、`-Pk=v`、`-P flag`（省略 `=v` 等价 `=true`）、`--param k=v`、`--param=k=v` 传入；未被任何 `@BuildParam` 或 `BuildTarget.Param*` 消费的 CLI 参数发出 `WARN006`。`lin.toml` 可在 `[params]` 段声明默认值（字符串、布尔与带 `_` 分隔的整数）。

`@Embed("path")` 或 `@Embed("path", optional: true)` 用于顶层 `const`（省略 `=` 初始值）。路径相对当前源文件，禁止空路径、绝对路径与 `..` 越界（`SEM065`）；受 `@When` 裁剪的分支不读盘。文件不存在或没有匹配项时，默认报告 `SEM065`。指定 `optional: true` 后，按声明类型得到空字符串、空字节切片或空的 `embed.Fs`。路径和类型限制仍然适用。

- **单文件**：绑定至 `String` 或 `Slice[U8]`（直接落只读 `.rodata`，全模式含 `bare` 通用）。
- **目录 / glob**：绑定至 `core.embed.Fs`（如 `@Embed("assets/**/*.txt")`），基于 `.rodata` 只读 LEF2 二进制索引块，零 GC（提供 `Len`/`IsEmpty`/`Has`/`Get`/`GetString`/`PathBytesAt`）。

### 11.5 Source Generator 契约

代码生成通过 `lin.toml` `[[generators]]` 注册的纯 Lin 独立子进程完成（配套 `std.gen` SDK）：

- **`phase = "pre"`**：在源码收集前运行，消费声明的外部 `inputs` 并输出至独立生成目录（自动加入模块搜索路径）。
- **`phase = "sem"`（默认）**：在前端解析与首轮语义分析后运行，接收只读语义快照 JSON，返回 `.gen.lin` 源码及定位到原始源码行的诊断信息。

### 11.6 检查阶段与工具边界

| 机制 | 检查对象 | 生效方式 |
|---|---|---|
| 类型、可见性、`@NoGc` 与 `unsafe` | 当前编译上下文中的程序 | 普通语义检查 |
| `@Test`、`@Bench`、`@Fuzz` | 标记的测试、基准和模糊测试入口 | 各命令按模式收集与执行。普通程序不会启动测试驱动 |
| `lin lint` | 可疑表达式、分支、未处理结果与冗余代码 | 输出 `LINT` 诊断，见附录 B.4 |
| `core.audit` | 不安全边界及可达的分配、阻塞调用 | `lin audit` 检查，注解不改变函数类型 |
| `.lins` | 模块声明、调用策略与行为规约 | 可选的 `lin spec` 命令，见附录 C |

`@audit.NoUnsafe` 默认检查当前函数的 `unsafe` 和 `@Extern` 使用。`transitive: true` 使检查继续进入 `core` 和 `std` 以外的被调函数。`@audit.Trust` 标识人工背书的边界。`reason` 为空会产生 `AUD005`，背书理由应能独立审查。

---

## 12. 程序执行与运行时边界

### 12.1 入口与退出

- 以源文件或包构建普通可执行程序时，入口为 `pub fun Main() -> I64` 或 `pub fun Main()`。前者的结果作为退出状态交给宿主，后者正常返回时状态为 0。库、导出模块和测试驱动各有自己的入口规则。
- `bare` 模式下 `Main` 退化为普通同步函数而非协程 `Task`，且禁止导入 `std.*`（报 `SEM065`，仅可使用 `core.*`）。
- **自定义 `_start` 与 UEFI `efi_main` 入口（仅限 `bare` 模式）**：在 `bare = true` / `--bare` / `*-none` / `*-uefi` 目标下，允许用户通过 `@Export("_start")`（通常配合 `@Naked`，也允许普通 `@NoGc` 函数）接管程序入口点；在 `*-uefi` 目标（`x86_64-uefi` / `aarch64-uefi` / `riscv64-uefi` / `loongarch64-uefi`）下，还支持定义 `@Export("efi_main") pub fun EfiMain(imageHandle: *CVoid, systemTable: *CVoid) -> USize` 直接作为 PE32+ EFI Application 的 `AddressOfEntryPoint`。此时不再强制要求定义 `Main()`（若同时定义了 `Main()` 也保持合法）。后端会跳过内置 `_start` / `Reset_Handler` 引导桩，直接将产物入口（ELF `e_entry` / PE `AddressOfEntryPoint` / Mach-O `LC_MAIN` / Cortex-M Reset Vector 含 Thumb 位 `| 1`）指向用户入口。在非 `bare` 模式下定义 `@Export("_start")` 会在语义期报 `SEM060`。
- 正常返回后执行所有挂起 `defer`；未捕获 `panic` 在终止前触发全局唯一的 `@PanicHandler`（若已注册；`recover` 捕获时不触发）。`bare` 模式默认触发目标硬件 trap（`ud2` / `brk #0` / `unreachable` / `ebreak`）。

### 12.2 整数溢出、除零与越界

- **整数算术溢出**：有符号与无符号整数的 `+`、`-`、`*` 及一元 `-` 在运行期采用**二进制补码回绕（wrapping）**语义，不触发运行时 panic；无后缀整数字面量在编译期进行目标值域溢出校验（`SEM010`）。
- **整数除法与取余**：整数 `/` 采用**向零截断**（truncated division），`%` 为**取余（remainder）**且余数符号与被除数一致（如 `-7 / 3 == -2`、`-7 % 3 == -1`、`7 % -3 == 1`）。有符号最小值的 `T.MIN / -1` 与 `T.MIN % -1` 在全平台按补码回绕语义分别返回 `T.MIN` 与 `0`（不触发硬件或 VM trap）。除数为 `0` 时触发运行时 `lin_panic` 展开（`bare` 模式触发 trap 或 `@PanicHandler`）。
- **越界访问**：`Array`、`Slice`、`List`、`String` 的安全下标与切片越界触发运行时 `lin_panic` 展开。
- **浮点运算**：遵循 IEEE-754 语义（`F16` / `F32` / `F64`）。

### 12.3 与语言联动的库接口

本节规定语法和工具依赖的库行为。未在此规定的函数签名、可用目标及错误枚举以对应版本的 `core`、`std` 模块声明为准。

| 接口 | 语言或运行时边界 |
|---|---|
| `core.prelude`、`std.prelude` | 提供当前构建可用的基础名称。使用 prelude 中的名字不需要普通导入。其他模块的扩展方法须进入作用域 |
| `Option[T]`、`Result[T, E]` | 第 4.7 节的类型简写和第 5.4 节的传播与短路操作按变体工作 |
| `List[T]`、`Map[K, V]`、`Set[T]` | 复制句柄共享内容。映射与集合的键需要 `Eq` 和 `Hash`。相等的键必须产生相同的散列值 |
| `Array[T, N]`、`Slice[T]` | 分别为内联值与只读视图。切片没有独立所有权，逃逸检查见第 9.3 节 |
| `Iter[T]`、`ReadSeq[T]`、`MutSeq[T]` | 迭代按 `Next` 终止条件推进。只读序列与可写序列分别提供读取与原位操作能力 |
| `ToString`、运算符 Trait | 插值和运算符表达式按第 2.7 节及第 6.4 节选用内建操作或用户实现 |
| `Channel[T]`、`Task[T]`、`Mutex[T]` | 收发、等待与共享可变状态的同步见第 9 章。时间限制使用 `std.time.Duration` |
| `core.ffi`、`core.mem`、`core.alloc` | 处理 C 类型、底层内存与显式分配。分配器、长度和对齐必须与释放操作匹配 |
| `std.ffi` | `ToCString` 返回 `?*U8`。输入含内部 NUL 或分配失败时返回 `.None`。成功时调用者负责用 `core.alloc.Free` 释放。`GcHandle` 必须显式释放或关闭。`DynamicLib` 在动态链接原生平台上按需加载共享库（不适用于默认零 libc 静态 Linux、WASM、JS 或裸机），句柄共享引用并须显式调用 `Close()` |
| `std.io` | `Reader.Read` 可以短读，`Writer.Write` 可以短写。以 `io.IoError` 报告错误的操作需要显式处理或传播 |
| `std.serde`、`std.json` | `Serialize` 与 `Deserialize` 按类型提供实现，`json.Encode` 与 `json.Decode[T]` 返回带错误的结果。`json.Parse` 产生动态 `Value` |
| `std.testing` | `@Test`、`@Bench` 与 `@Fuzz` 由对应工具收集。测试方法可调用 `Snapshot` 与 `ForAll`。测试与基准上下文由驱动程序提供 |

### 12.4 目标能力与执行环境

- `BuildTarget.POINTER_WIDTH` 决定 `ISize` 和 `USize` 的位宽。跨边界的布局必须按目标核对，不得把宿主指针宽度用于交叉编译的产物。
- `HAS_THREADS`、`HAS_FS`、`HAS_NET`、`HAS_PROCESS` 是独立的编译期能力（在 `BuildTarget.IS_BARE == true` 时全为 `false`）。能力位为真不保证执行环境已授权某个路径、套接字或进程。调用仍可能失败。
- 原生托管目标可通过 `std.runtime` 访问 GC 统计。调度服务由线程能力控制。WASM 和 JS 的托管目标支持 GC，但不能据此推导可用 `spawn` 或 `select`。
- 对导出符号的外部调用必须遵从目标 ABI。JS 模块、WASM 模块与原生共享库的宿主加载协议各自独立。通过整数传递线性内存地址时，调用双方须约定有效范围和生命周期。

### 12.5 热更新边界

热更新由构建选项显式开启。包级 `hot_update`、文件级 `@file:HotUpdate` 或声明级 `@HotUpdate` 选择参与热更新的代码。基线元数据 `.linmeta` 与原生产物配套使用。补丁 `.lbc` 不能任意改变已存在的基线类型布局、可更新函数签名或全局变量类型与大小，相关不兼容报告 `BE010`。

`std.hot.LoadPatchFile` 返回 `Report ! HotError`。`RevertAll` 恢复原有的函数实现。既有对象状态、已经完成的 I/O 及应用自定义迁移均不因回退而自动撤销。

---

## 附录 A：核心文法

下列产生式与第 2 章的词法规则配套使用。小写名称表示词法单元或受约束的片段。`ident` 包括合法的转义标识符。`tuple_index` 表示十进制位置字段编号，`array_length` 是第 4.6 节的常量长度，`asm_text` 是第 10.4 节的花括号平衡汇编正文。

文法汇总给出可识别的形式。第 7.1 节决定运算顺序与结合性，第 7.3 节负责方括号消歧，第 2.6 节决定分隔与尾表达式。是否可以省略函数体、模式能否用于不可失败解构、左值是否合法、控制流能否越界等仍按相应章节判定。文件末尾或右花括号可结束最后一项。

### 附录 A.1：文件、声明与注解

```ebnf
SourceFile    = { FileAttr sep } { ImportDecl sep } { TopItem sep } .
ImportDecl    = { Attr } [ "pub" ] "import" ModulePath [ "as" ident | "{" ImportItems "}" ] .
ModulePath    = ident { "." ident } .
ImportItems   = ImportItem { sep ImportItem } [ sep ] .
ImportItem    = ident [ "as" ident ] .
TopItem       = { Attr } TopDecl | Attr { Attr } "{" [ Items ] "}" .
Items         = TopItem { sep TopItem } [ sep ] .
TopDecl       = StructDecl | EnumDecl | TraitDecl | DefDecl | FuncDecl
              | AliasDecl | ConstDecl | GlobalLetDecl | GlobalVarDecl .
Vis           = "pub" | "internal" .

Attr          = "@" AttrBody .
FileAttr      = "@" "file" ":" AttrBody .
AttrBody      = [ ident "." ] ident [ "(" [ AttrArgs ] ")" ] .
AttrArgs      = AttrArg { "," AttrArg } [ "," ] .
AttrArg       = [ ident ":" ] Expr .

StructDecl    = [ Vis ] "struct" ident [ TypeParams ] ( StructBody | TupleBody ) .
StructBody    = "{" [ StructField { sep StructField } [ sep ] ] "}" .
StructField   = { Attr } [ Vis ] [ "let" ] ident ":" Type [ "=" Expr ] .
TupleBody     = "(" [ TupleField { "," TupleField } [ "," ] ] ")" .
TupleField    = { Attr } [ Vis ] [ "let" ] Type [ "=" Expr ] .
EnumDecl      = [ Vis ] "enum" [ "(" Type ")" ] ident [ TypeParams ]
                "{" [ EnumVariant { sep EnumVariant } [ sep ] ] "}" .
EnumVariant   = ident [ TupleVariant | StructBody | "=" Expr ] .
TupleVariant  = "(" [ TypeList ] ")" .

TraitDecl     = [ Vis ] "trait" ident [ TypeParams ] [ ":" TraitList ] [ WhereClause ]
                "{" [ TraitMember { sep TraitMember } [ sep ] ] "}" .
TraitMember   = { Attr } [ "pub" ] [ "unsafe" ] Signature [ Block ] .
DefDecl       = "def" [ TypeParams ] TypeName [ "[" TypeArgList "]" ]
                [ ":" TraitList ] [ WhereClause ]
                "{" [ DefMember { sep DefMember } [ sep ] ] "}" .
DefMember     = { Attr } ( FuncDecl | ConstDecl ) .
FuncDecl      = [ Vis ] [ "unsafe" ] Signature [ Block ] .
Signature     = "fun" ident [ TypeParams ] "(" [ ParamList ] ")"
                [ "->" Type ] [ WhereClause ] .
ParamList     = Param { "," Param } [ "," ] .
Param         = [ "var" ] ( "self" | ident ":" [ "..." ] Type ) | "..." .
AliasDecl     = [ Vis ] "alias" ident [ TypeParams ] "=" Type .
ConstDecl     = [ Vis ] "const" ident [ ":" Type ] [ "=" Expr ] .
GlobalLetDecl = [ Vis ] "let" ident [ ":" Type ] "=" Expr .
GlobalVarDecl = [ Vis ] "unsafe" "var" ident [ ":" Type ] [ "=" Expr ] .
```

### 附录 A.2：类型与泛型约束

```ebnf
TypeParams    = "[" ident { "," ident } [ "," ] "]" .
WhereClause   = "where" WherePred { "," WherePred } [ "," ] .
WherePred     = ident ":" BoundList .
BoundList     = TraitRef { "&" TraitRef } .
TraitList     = TraitRef { "," TraitRef } .
TraitRef      = TypeName [ "[" TypeArgList "]" ] .
TypeName      = ModulePath .
TypeArgList   = TypeArg { "," TypeArg } [ "," ] .
TypeArg       = Type | "_" | array_length .
TypeList      = Type { "," Type } [ "," ] .
ParamTypeList = ParamType { "," ParamType } [ "," ] .
ParamType     = [ "var" ] Type .
Type          = PrefixType [ "!" PrefixType ] .
PrefixType    = ( "^" | "*" | "?" ) PrefixType | PrimaryType .
PrimaryType   = TypeName [ "[" TypeArgList "]" ] | "dyn" TraitRef
              | "(" Type ")" | "(" [ ParamTypeList ] ")" "->" Type
              | "struct" "(" [ TypeList ] ")"
              | "struct" "{" [ AnonFieldDecls ] "}" .
AnonFieldDecls = AnonField { sep AnonField } [ sep ] .
AnonField     = ident ":" Type .
```

### 附录 A.3：表达式、构造与调用

```ebnf
Expr          = Operand { BinaryOp Operand | "is" Pattern } .
Operand       = { UnaryOp } Primary { Suffix } .
Primary       = ident | "self" | Literal | "(" Expr ")" | Block
              | ListLit | MapLit | ValueLit | Lambda | IfExpr | MatchExpr
              | ForExpr | SelectExpr | ScopedExpr | JumpExpr | AsmExpr .
Literal       = int_lit | float_lit | str_lit | char_lit
              | bool_lit | byte_lit | bytes_lit .
UnaryOp       = "-" | "!" | "~" | "&" | "*" | "<-" | "try" | "box" .
BinaryOp      = "*" | "/" | "%" | "+" | "-" | "<<" | ">>" | "&" | "^" | "|"
              | ".." | "..=" | "??" | "<" | "<=" | ">" | ">="
              | "==" | "!=" | "&&" | "||" | "<-" .
Suffix        = ( "." | "?." ) ( ident | tuple_index )
              | "[" TypeArgList "]" | ( "[" | "?[" ) Subscript "]"
              | "(" [ CallArgs ] ")" | TrailingLambda | FieldValues | "as" Type .
Subscript     = Expr | [ Expr ] ( ".." | "..=" ) [ Expr ] .
CallArgs      = CallArg { "," CallArg } [ "," ] .
CallArg       = [ "var" | "..." ] Expr .
ExprList      = Expr { "," Expr } [ "," ] .

ListLit       = "[" [ ExprList ] "]" .
MapLit        = "[" ( ":" | MapEntry { "," MapEntry } [ "," ] ) "]" .
MapEntry      = Expr ":" Expr .
ValueLit      = "." ( ident | "(" [ ExprList ] ")" | FieldValues ) .
FieldValues   = "{" [ FieldValue { sep FieldValue } [ sep ] ] "}" .
FieldValue    = ident ":" Expr .

Lambda        = [ [ "var" ] ident | "(" [ LambdaParams ] ")" ] "=>" Expr .
LambdaParams  = LambdaParam { "," LambdaParam } [ "," ] .
LambdaParam   = [ "var" ] ident [ ":" Type ] .
TrailingLambda = "{" [ Binding { "," Binding } ] "=>" [ Statements ] "}" .
Binding       = [ "var" ] ident .
ScopedExpr    = ( "unsafe" | "spawn" | "recover" | "fixed" "(" ExprList ")" ) Expr .
JumpExpr      = "return" [ Expr ] | "panic" Expr | ( "break" | "continue" ) [ ident ] .
AsmExpr       = "asm" [ "(" [ AsmItem { "," AsmItem } [ "," ] ] ")" ] "{" asm_text "}" .
AsmItem       = [ "var" | "out" ] ident | str_lit | "." ident .
```

### 附录 A.4：语句、控制流与模式

```ebnf
Block         = "{" [ Statements ] "}" .
Statements    = Stmt { sep Stmt } [ sep ] .
Stmt          = LocalConst | LocalBind | DestructStmt | DiscardStmt
              | DeferStmt | AssignStmt | Expr .
LocalConst    = "const" ident [ ":" Type ] "=" Expr .
LocalBind     = ( "let" | "var" ) ident [ ":" Type ] "=" Expr .
DestructStmt  = "let" Pattern "=" Expr .
DiscardStmt   = "_" "=" Expr .
DeferStmt     = "defer" Expr .
AssignStmt    = Expr AssignOp Expr .
AssignOp      = "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "&=" | "|=" | "^=" | "<<=" | ">>=" .

IfExpr        = "if" ( "let" Pattern "=" Expr | Expr ) Block [ "else" ( IfExpr | Block ) ] .
MatchExpr     = "match" Expr "{" [ MatchArm { sep MatchArm } [ sep ] ] "}" .
MatchArm      = Pattern [ "if" Expr ] "=>" Expr .
SelectExpr    = "select" "{" SelectArm { sep SelectArm } [ sep ] "}" .
SelectArm     = "_" Block | [ "let" Pattern "=" ]
                ( "<-" Expr | Expr "<-" Expr ) [ "if" Expr ] Block .
ForExpr       = [ ident ":" ] "for" [ "let" Pattern "=" Expr
              | ident [ "," ident ] "in" Expr | Expr ] Block .

Pattern       = SinglePat { "|" SinglePat } .
SinglePat     = "_" | [ "-" ] int_lit | str_lit | bool_lit | char_lit | byte_lit | ident
              | [ ident ] "." ident [ "(" [ PatList ] ")" | "{" [ NamedPatList ] "}" ]
              | "." "(" [ TuplePatList ] ")" | "." "{" [ NamedPatList ] "}"
              | "[" [ SeqPatList ] "]" .
PatList       = Pattern { "," Pattern } [ "," ] .
TuplePatList  = ( "..." | Pattern { "," Pattern } [ "," "..." ] ) [ "," ] .
NamedPatList  = ( "..." | FieldPat { sep FieldPat } [ sep "..." ] ) [ sep ] .
FieldPat      = ident [ ":" Pattern ] .
SeqPatList    = ( SeqRest | Pattern { "," Pattern } [ "," SeqRest ] ) [ "," ] .
SeqRest       = "..." [ ident | "_" ] .
```

---

## 附录 B：诊断码索引

所有编译器诊断统一采用纯英文消息与分层诊断码，格式为 `error[CODE]: <message>` 或 `warning[CODE]: <message>`（双语详解由文档站维护，测试优先按诊断码断言）。

### 附录 B.0：词法错误（`LEX0xx`）与语法错误（`SYN0xx`）

| 诊断码 | 含义 |
|---|---|
| `LEX001` | 文件级文档注释 `//!` 未位于文件顶部 |
| `LEX002` | 未闭合的块注释 `/* ...` |
| `LEX003` | 数值字面量进制前缀未使用小写 `0b` / `0o` / `0x` |
| `LEX004` | 非法数值字面量、数字或指数 |
| `LEX005` | 二进制/八进制整数字面量溢出 128 位 |
| `LEX006` | 非法数值字面量后缀 |
| `LEX007` | 非法或未知转义序列（`\x`、`\u{...}` 等） |
| `LEX008` | 未闭合的字符串、多行字符串、内插、字符或字节字面量 |
| `LEX009` | 多行字符串格式或缩进错误 |
| `LEX010` | 空字符或空字节字面量 |
| `LEX011` | 非法 UTF-8、非 ASCII 字节字面量或文件头 UTF-8 BOM |
| `LEX012` | 意外字符或字节 |
| `SYN001` | 期望或意外的语法 token（通用解析错误） |
| `SYN002` | 块内误用 `,` 分隔（应使用换行或 `;`） |
| `SYN003` | `@file:` 属性或 `import` 声明顺序错误 |
| `SYN004` | 模块级可变全局变量缺少 `unsafe`（应写 `unsafe var`） |
| `SYN005` | 泛型参数不支持内联约束（应使用 `where` 子句） |
| `SYN006` | `struct` / `enum` 不支持 `where` 约束 |
| `SYN007` | 非法字段或参数修饰符（如 `struct` 字段写 `var`、参数写 `let`、匿名结构字段带修饰符） |
| `SYN008` | `enum(Int)` 不支持泛型参数 |
| `SYN009` | 非法可变参数（位置错误、出现在 lambda 中或带 `var` 修饰） |
| `SYN010` | `select` 默认分支 `_` 不能带 `if` 守卫 |
| `SYN011` | 非法 `select` 分支语法 |
| `SYN012` | 列表字面量中混用映射分隔符 `:` |
| `SYN013` | Trailing Lambda 参数列表缺少 `,` 或 `=>` |
| `SYN014` | `else` 出现在新行。移到前一分支的右花括号所在行 |

### 附录 B.1：语义错误（`SEM0xx`）

| 诊断码 | 含义 |
|---|---|
| `SEM010` | 通用类型不匹配、非法操作、整数字面量越界、缺少 `Eq`/`Hash`/`Ord`、`fixed` 非托管目标、不可反驳的 `is`/`if let`/`for let` 模式、跨 `&&` 或与 `match` 分支模式重名的 `is` 绑定 |
| `SEM011` | 返回值类型不匹配（含 `panic` 实参非 `String`） |
| `SEM012` | 条件表达式或 `match` 守卫非 `Bool` |
| `SEM015` | 未定义的标识符、符号、函数或方法 |
| `SEM016` | 禁止修改或传入 `var`：`struct` `let` 字段、不可变绑定、`const`、非左值 |
| `SEM019` | 未知或不可构造的 `struct`/`enum`/变体/字段，或缺少必填字段 |
| `SEM026` | 实参数量或泛型实参数量不匹配，或调用非可调用目标 |
| `SEM031` | 可见性越权（私有或跨包 `internal`、跨包 `pub import`、经由 `alias`/`pub import` 提权导出非公开项） |
| `SEM032` | 选择性导入或重导出的符号在目标模块中不存在，或非法别名目标（成员路径、函数/常量附带泛型参数或偏特化） |
| `SEM040` | 缺少 `unsafe` 边界或 `fixed` 作用域（含对托管堆绕过 `fixed` 取址） |
| `SEM041` | 违反 `@NoGc` 约束 |
| `SEM042` | 违反 `@ReprC` 或 `@Union` 约束 |
| `SEM043` | `@Extern` / `@Export` / C 变参中出现非 FFI-safe 类型（含 `F16` / `I128` / `U128`） |
| `SEM044` | `CStr` 非字符串字面量、非法 `asm` 操作数/占位符/clobber/选项或未知 `@Extern`/`@Export` `abi` |
| `SEM045` | `@Attribute` 字段类型非编译期常量标量/`String`/无载荷 `enum`/其切片 |
| `SEM046` | 未定义或未标 `@Attribute` 的注解，或 `@ThreadLocal` 位置非法 |
| `SEM047` | 注解实参非法，或模块顶层 `let` 非并发安全同步类型 |
| `SEM048` | 无法推导隐式 `.Variant` 的目标枚举类型 |
| `SEM049` | 未知枚举变体或变体字段 |
| `SEM050` | 非法 `as` 类型转换 |
| `SEM051` | 多个导入模块提供的同名扩展方法冲突 |
| `SEM052` | 违反孤儿规则 |
| `SEM053` | `@NoReturn` 函数返回类型必须为 `Unit` |
| `SEM054` | `@NoReturn` 函数并非所有路径均发散 |
| `SEM055` | 禁止使用 `return`/`break`/`continue`/`try` 跳出 `defer` 或 `recover` |
| `SEM056` | 调用点 `var` 实参标注与形参不匹配 |
| `SEM057` | 类型不支持字符串内插 `${expr}` |
| `SEM058` | 可变参数或 `...expr` 展开错误 |
| `SEM059` | 缺少容器泛型/长度参数或目标类型上下文 |
| `SEM060` | 非法 `@Export`，或 `select` 为空/含多个 `_` 分支 |
| `SEM061` | 不满足 `where` 或 `@Derive` Trait 约束，或引用未声明类型参数/Trait |
| `SEM062` | 重复函数、同文件的重复固有实现、冲突的 Trait 实现或同一类型的同名方法 |
| `SEM063` | 非法 `?.`/`?[`（需 `Option`）或 `??`（需 `Option`/`Result`） |
| `SEM064` | 非法 `try`，或非法 `@PanicHandler` |
| `SEM065` | 目标能力门禁（`@When` 裁剪、重导出 `@When` 守卫不兼容、缺 `HAS_THREADS`、`bare` 禁用内建与 `import std.*`、非 `x86_64` 跨 ABI）、`@Embed` 错误、循环 `alias`/`type`/`pub import` 链、非法 `@Align`/`@Section` |
| `SEM066` | 禁止 `def` 别名，或非法 `@Interrupt` / `@Naked` / `@TailRec` |
| `SEM067` | `break`/`continue` 引用未定义循环标签 |
| `SEM068` | 注解不可应用于当前声明目标 |
| `SEM069` | 不可重复注解被重复使用 |
| `SEM070` | 禁止 `let _ = expr`（应使用 `_ = expr`） |
| `SEM071` | 禁止隐式丢弃非 `Unit` 非发散表达式值 |
| `SEM072` | 非常量或负的 `Array[T, N]` 长度，或非常量局部整数 `const` |
| `SEM073` | Trait 继承或实现错误（循环继承、缺失方法、签名不匹配等） |
| `SEM074` | 闭包或 `spawn` 禁止捕获外层 `var` 形参 |
| `SEM075` | 非法 `enum(Int)`（泛型、非 `<=64` 位整数底层、带载荷、非常量/越界/重复判别值） |
| `SEM076` | `match` 未穷尽 |
| `SEM077` | 栈源或形参 `Slice[T]` 逃逸违规 |
| `SEM078` | 在 `core`/`std` 之外使用 `@Intrinsic` |
| `SEM079` | 引用了已升级为错误的 `@Deprecated` 项（`level: .Error` 或达到 `errorSince`） |

### 附录 B.2：警告（`WARN0xx`）与包管理（`PKG0xx`）

| 诊断码 | 含义 |
|---|---|
| `WARN001` | 发散语句之后的不可达代码 |
| `WARN002` | 未使用的局部变量 |
| `WARN003` | 引用了 `@Deprecated` 项 |
| `WARN004` | 未使用的 `import` 或选择性导入项（可由 `lin fix` 自动移除） |
| `WARN005` | 从未修改的 `var` 局部变量（可由 `lin fix` 自动改为 `let`） |
| `WARN006` | 通过 `-P`/`--param` 传入但未被任何 `@BuildParam` 或 `BuildTarget.Param*` 消费的构建参数 |
| `WARN007` | 使用已弃用的 `if let` / `for let` 语法（建议改用 `if expr is Pattern` / `for expr is Pattern`，可由 `lin fix` 自动安全迁移） |
| `PKG001` | `lin.toml` 依赖错误 |
| `PKG002` | 无效 Git 依赖 |
| `PKG003` | 无法检出依赖版本/引用 |
| `PKG004` | 无法写入 `lin.lock` |
| `PKG005` | 无法从索引解析 `pkg@version` |
| `PKG006` | 锁定版本在索引中缺失或被篡改 |
| `PKG007` | 导入名与其他依赖冲突 |
| `PKG008` | 检出的包 `lin.toml` 与索引不匹配 |
| `PKG009` | 加载导入模块失败 |
| `PKG010` | 包管理或工具链操作不合法，例如指定了不存在的二进制入口、无效工具链版本或试图删除使用中的工具链 |

### 附录 B.3：代码生成（`GEN0xx`）、IR（`IR0xx`）与后端（`BE0xx`）

| 诊断码 | 含义 |
|---|---|
| `GEN001` | Source Generator 配置、编译、运行失败或生成器主动上报的错误 |
| `IR001` | 类型或栈槽布局非法，或调用目标未能解析 |
| `IR002` | 布局中的 GC 指针偏移越界 |
| `IR003` | 函数缺少控制流图 |
| `IR004` | 基本块缺少终结指令 |
| `IR005` | 参数或局部栈槽的编号或尺寸非法 |
| `IR006` | 虚拟寄存器未定义或指令操作数非法 |
| `IR007` | 读取指令引用非法寄存器 |
| `IR008` | 写入指令引用非法寄存器 |
| `IR009` | GC 读取指令引用非法寄存器 |
| `IR010` | GC 写入指令引用非法寄存器 |
| `IR011` | 调用指令的目标或结果非法 |
| `IR012` | 调用指令的实参非法 |
| `IR013` | 动态分派所需的虚表缺失 |
| `IR014` | 终结指令未设置 |
| `IR015` | 无条件跳转目标非法 |
| `IR016` | 条件或条件跳转目标非法 |
| `IR017` | 多路分支指令非法 |
| `IR018` | 多路分支的分支块非法 |
| `IR019` | 返回指令的虚拟寄存器非法 |
| `BE001` | 未解析的符号、局部标签、直接调用、外部调用或未定义函数 |
| `BE002` | 当前架构不支持的内嵌汇编指令 |
| `BE003` | 启用 `no_libc` / `--no-libc` 时尝试链接外部 C 符号 |
| `BE004` | 写入输出产物（可执行文件、目标文件、热更基线元数据）失败 |
| `BE005` | 缺少入口函数 `Main()` |
| `BE006` | 非法 `@Interrupt` 中断向量名 |
| `BE007` | 裸机 Flash 或 RAM 容量溢出 |
| `BE008` | `--soft-float` 模式下不支持的硬件浮点/SIMD 运算，或未启用 `--soft-float` 时在 `x86_64` `@Interrupt` 内使用显式浮点/SIMD |
| `BE009` | 不支持的原生目标平台或缺少对应发射器/链接器 |
| `BE010` | 热更新（`--hot-update`）补丁 ABI 不兼容（基线类型布局、函数签名或全局变量变更） |

### 附录 B.4：静态分析、能力审计与规约

下列诊断由对应工具产生。`lin lint` 的 `correctness` 包含 `LINT001`、`LINT002`、`LINT007`，`style` 包含 `LINT009` 和 `LINT010`，其余规则属于 `suspicious`。`lin audit` 的报告可包含违规的最短调用路径。`lin spec` 的状态含义见附录 C。

| 诊断码 | 含义 |
|---|---|
| `LINT001` | 值与自身比较，或二元运算冗余 |
| `LINT002` | 条件重复或分支体相同 |
| `LINT003` | `unsafe` 块中没有需要它的操作 |
| `LINT004` | 循环中登记 `defer`，清理动作累积到函数退出时才执行 |
| `LINT005` | 布尔条件为常量，或逻辑表达式有多余的字面量 |
| `LINT006` | 浮点值的精确相等比较 |
| `LINT007` | 无符号整数与零之间的无效比较 |
| `LINT008` | 空的 `Err` 处理分支丢弃错误 |
| `LINT009` | 冗余布尔比较或表达式 |
| `LINT010` | 可用 `??` 简化的 `Option` 匹配 |
| `AUD001` | `@audit.NoAlloc` 可达分配操作或不能排除分配的边界 |
| `AUD002` | `@audit.NoBlocking` 可达阻塞操作 |
| `AUD003` | `@audit.NoUnsafe` 范围内出现不安全操作或外部调用 |
| `AUD004` | 违反 `[audit]` 中的依赖限制或外部符号策略 |
| `AUD005` | `@audit.Trust` 缺少非空的 `reason` |
| `SPEC001` | 规约语法、模块路径、重复定义、谓词或自洽性检查失败 |
| `SPEC002` | 规约要求的声明在实现中缺失 |
| `SPEC003` | 可见性、签名、字段、变体或其他声明形状不匹配 |
| `SPEC004` | 实现违反静态能力、调用或导入策略 |
| `SPEC005` | 显式样例的输入、执行、返回值或断言不符合约束 |
| `SPEC006` | 验证结论不足，例如有效样本太少或状态未覆盖 |
| `SPEC007` | 生成的验证失败，包括性质反例、状态机失败或验证运行异常 |
| `SPEC008` | 规约锁写入、解析、文件集合或配置摘要检查失败 |
| `SPEC009` | L3 发现反例或无法完成要求的证明，检查反例、建模限制与展开界限 |
| `SPEC010` | L4 无法将实现、辅助函数或规约导出到 Lean 4 |

---

## 附录 C：程序规约与验证（Lin Spec，可选、实验性）

Lin Spec 是工具链内置的程序规约与验证工具，通过 `lin spec` 调用。`.lins` 文件不改变普通 `.lin` 声明的类型、可见性或调用语义。没有规约文件的项目仍可正常编译、测试、使用 LSP 和 MCP。本附录描述当前实验性语法及其验证边界。

### 附录 C.1：发现文件与确定模块

- 每份文件以 `spec module .` 或 `spec module path.to.module` 开头。源目录内的旁路文件属于所在目录模块。显式路径必须与其相符。无清单的单文件模式要求 `spec module .`。
- 在包内，工具扫描源码入口和独立的规约目录。`[spec].entry` 默认为 `specs`。独立目录中的模块路径相对于包源码入口。`.` 表示按目录位置映射的模块。不要在路径前重复包名。
- 同一模块的规约合并后检查。可写 `import`、`struct`、`enum`、`trait`、`helper fun`、函数或方法签名，另有 `policy`、`invariant`、`gen` 和 `machine`。同一目标的重复规约或相互冲突的策略报告 `SPEC001`。

### 附录 C.2：静态检查与策略

`lin spec check --spec-only` 在实现尚不存在时检查规约语法和内部一致性。`lin spec check` 再与实现核对声明、参数类型、可变性和返回类型等信息，并进行 L1 静态策略检查。结构不匹配、实现缺失或违反策略会阻止相关模块进入下一层验证。

`policy` 可写在模块或函数规约中。`forbid` 和 `allow` 后用逗号列出策略项。内建能力为 `unsafe`、`alloc`、`blocking`、`fs`、`net`、`process`、`threads` 和 `gc`。`call("std.time.*")` 与 `import("std.http")` 分别针对调用和导入。`read("glob")` 与 `write("glob")` 针对用户声明的全局变量的读写帧条件，沿调用图传递分析并在遇到不透明间接或动态调用时保守告警；`allow` 按通配符匹配豁免具体全局名（例如模块级 `forbid write("*")` 配合函数级 `allow write("gCounter")`）。包可在 `[spec.policies]` 中声明能力组，例如下面的 `pure` 可以用于 `policy { forbid pure }`。

```toml
[spec]
entry = "specs"
min_cases = 500
timeout_ms = 5000

[spec.policies]
pure = ["unsafe", "alloc", "blocking", "fs", "net", "process"]
```

策略依赖工具能分析的声明和调用路径。对外部代码、动态调用或工具未建模的行为，还需要运行环境和项目自身的限制。

### 附录 C.3：值域、谓词与显式样例

将下一对文件分别保存为同一库包的 `src/percent.lins` 和 `src/percent.lin`。`Percent` 的实现只在越界时调整值。这里的后置条件只规定结果范围，三个样例再约束具体点。

```lins
spec module .

policy { forbid unsafe, fs, net }

fun Percent(x: I64) -> I64 {
    domain { x in -50..=150 }
    ensures(y) { y >= 0 && y <= 100 }
    examples {
        (-1) => 0
        (42) => 42
        (120) => 100
    }
}
```

```lin
pub fun Percent(x: I64) -> I64 {
    if x < 0 { return 0 }
    if x > 100 { return 100 }
    x
}
```

- `domain` 中的 `x in a..b`、`x in a..=b` 或 `x in [a, b]` 指定生成值的范围或候选列表。`requires` 定义输入前提，`ensures(y)` 使用结果名 `y` 描述返回后的约束。显式样例违反输入前提时，验证失败，不能通过过滤忽略。
- `examples` 的一项可写成 `(args) => expected`、`(args) => expected where predicate` 或 `(args) => is pattern [where predicate]`（其中 `where` 可省略，取代旧的 `=> let` 写法）。对方法可调用准备好的接收者，检查修改后的 `self`。相同的样例准备值可以用于独立的验证。
- 谓词表达式支持有界量词与蕴含：`forall(lo..hi, i => pred)`、`forall(lo..=hi, i => pred)`、`forall(xs, x => pred)`、`forall(xs, (i, x) => pred)`、`exists(...)` 及 `implies(a, b)`。
- 顶层 `helper fun Name[T](params) -> Ret { ... }` 定义仅供 `.lins` 规约复用的旁路纯辅助函数；不能标注 `pub`/`internal`，不参与实现签名核对，也不进入生产产物。
- `old(expr)` 仅可在 `ensures` 中使用，参数必须可安全快照。需要比较对象状态时优先选取具体标量，如 `old(self.balance)`。指针、托管引用或动态对象本身不能充当快照。
- `invariant Wallet { self.balance >= 0 }` 约束类型的有效状态。`gen Order(seed) => ...` 为用户类型提供生成表达式。泛型函数可用 `instantiate [I64], [String]` 列出验证实例。

### 附录 C.4：状态机

`machine` 描述跨多次调用的状态变化。以下片段假设 `Door.New()` 产生关闭的门，字段 `st` 返回状态，`Open` 和 `Lock` 在成功时更新状态并返回真。

```lins
spec module .

machine DoorFlow for Door {
    init => Door.New()
    state(self) => self.st
    initial: .Closed
    terminal: .Locked
    actions {
        Open() : .Closed -> .Open when self.Open()
        Lock() : .Closed -> .Locked when self.Lock()
    }
}
```

`init` 给出实例，`state(self)` 将对象映射到状态，`initial` 指定起点，`terminal` 指定终态。每项动作给出允许的源状态和预期目标状态。未覆盖需要到达的非初始状态会导致 `SPEC006`。

可选的 `verify { explore: bounded; maxDepth: 8; deadlockFree: true }` 块启用有界 BFS 状态空间穷举与死锁检测（默认 `explore: random`）：当 `deadlockFree: true` 且存在非终态没有可用迁移时报告 `SPEC007`。

### 附录 C.5：验证、重放与规约锁

在附录 C.3 的 `Percent` 示例包中运行以下命令。仅在初次建立基线或已审阅规约变更时运行 `lock`。

```bash
lin spec check --spec-only
lin spec check
lin spec lock
lin spec verify --seed 42 --format json
```

- `lin spec lock` 写入包根目录的 `.lins.lock`，记录规约文件集合、逐文件 SHA-256 及规范化配置摘要。已有锁时检查和验证会比较它。增删规约、内容变化或配置变化可能触发 `SPEC008`。锁和规约都应纳入版本审查。锁文件自身不能阻止有写入权限的人更新它。
- 未显式启用证明时，`verify` 在静态检查后运行 L2 示例、生成测试及状态机验证。`--seed` 指定生成种子，`--timeout` 指定毫秒超时，`--keep-gen` 可保留生成的验证源码。`min_cases` 是有效样本数要求，过滤后的有效数可能少于总生成数。
- `--format json` 报告顶层 `status`、`lockedHashMatch` 与分项 `results`。使用附录 C.2 的配置时，目标是检查 3 个显式样例和至少 500 个有效生成输入。结果可包含 `code`、`seed`、`validCases`、`totalGenerated` 和 `counterexample`。失败或结论不足（`inconclusive`）均返回退出码 1。
- 测试通过仅说明本次检查与已执行输入符合声明。若实现对所有输入都返回 42，范围条件仍成立，但示例会失败。要保证区间内的所有输入都保持原值，还需明确写出这一性质并选择相应验证方法。

### 附录 C.6：验证级别与结果

`lin spec verify` 先执行 L1。未指定级别且函数未声明验证模式时，行为验证使用 L2。L3 按函数启用。L4 使用单独的导出命令。

| 选择 | 检查范围 |
| --- | --- |
| `check` 或 `verify --level l1` | 声明、签名、策略及已有的规约锁。`check --spec-only` 可在没有实现时检查规约本身。 |
| `verify --level l2` | 显式样例、生成测试和状态机。跳过 L3，即使函数声明了 `mode: prove`。 |
| `verify --level l3` | 没有 `verify` 块但有 `requires` 或 `ensures` 的函数采用 `auto`。显式模式优先。 |
| `export --backend lean4` | 生成独立的 Lean 4 项目，见附录 C.7。`--level` 不接受 `l4`。 |

函数规约内可写 `verify { mode: auto; unwind: 16 }`。`unwind` 为正整数，默认 16，限制循环和有界量词等结构的展开。`test` 使用 L2。`auto` 和 `prove` 都先尝试 L3。遇到无法建模的特性、展开不足或求解器返回 `unknown` 时，`auto` 可回退到 L2，`prove` 要求给出证明，不能静默降级。已找到的反例会使验证失败。若发现输入不变量与前置条件不可同时满足，报告 `SPEC006` 和 `inconclusive`。

L3 对实现的类型化中间表示进行有界模型检验。`domain` 选择 L2 生成输入，**不限制 L3 的输入范围**。L3 以输入类型、输入不变量与 `requires` 为前提，检查已建模路径的后置条件、不变量和安全义务。例如，对没有前置条件的 `U8` 参数，`domain { x in [0, 1, 254] }` 仍允许 L3 找到 `x = 255` 的反例。除零等运行时错误也可能导致失败。

- 支持的纯值子集包括 `Bool`、定宽整数 `I8` 至 `I128` 和 `U8` 至 `U128`、`ISize`、`USize`、枚举、纯值结构体和部分定长数组操作。整数按 Lin 位宽和回绕规则解释。指针宽度相关整数取所选目标的 32 或 64 位。浮点数、字符串、GC 集合、裸指针、并发和 I/O 超出该子集。
- `--solver builtin|z3|cvc5` 优先于 `[spec].solver`，默认使用内置的位向量求解器。`z3` 和 `cvc5` 要求环境中有相应可执行文件。求解器选择不计入规约锁。比较两次结果时应记录目标、求解器和展开界限。
- L3 得出成功、失败或结论不足的分项后，跳过该函数对应的 L2 生成性质测试。显式样例和状态机仍可产生独立的 L2 分项。应逐项读取 `results` 中的 `level` 和 `status`，不能仅根据请求的级别或顶层 `status` 判断证明范围。

| 分项状态 | 含义 |
| --- | --- |
| `tested` | 本次执行的输入满足检查，不推及未执行的输入。 |
| `proved` | L1 静态检查成立，或 L3 在所选目标、模型和展开界限内排除了违反性质的执行。 |
| `failed` | 检查失败。`code` 标明原因，有反例时提供 `counterexample`。`SPEC009` 也可能表示严格证明无法完成。 |
| `inconclusive` | 有效样本、状态覆盖或前提可满足性等条件不足以支持结论。 |
| `exported` | 已生成 Lean 4 定义与待证命题。证明状态需另外检查。 |

### 附录 C.7：Lean 4 导出

`lin spec export --backend lean4 --out .lin/spec-export/lean4` 使用所选目标的类型和单态化实现，生成模块 `.lean` 文件、`lakefile.lean` 和 `lean-toolchain`。省略 `--out` 时使用示例中的默认目录。导出器为支持的函数生成定义及名为 `<Fn>_spec` 的定理骨架。

- 导出支持纯值整数和布尔运算，以及能翻译的枚举、结构体、`helper fun` 和类型不变量。`I128` 和 `U128` 使用 `BitVec 128`，有符号运算按源类型解释。L3 与 L4 的可用子集不完全相同。
- 前置条件限定实现及后置条件的适用范围。导出的命题包含相应的安全义务，例如除数非零。输入与结果的类型不变量也参与检查，包括可建模的 `Option` 和 `Result` 变体所携带的值。
- 不支持的实现、辅助函数或谓词会产生 `SPEC010`。只要有失败项，导出命令就以非零状态退出。目录中存在部分产物不能代表所有项目已导出。
- `level: "L4", status: "exported"` 只表示导出成功。生成的 `by sorry` 是占位证明，Lean 可以带警告接受它。应核对命题和实现，补全证明后在导出目录运行 `lake build`，并用 `#print axioms <Fn>_spec` 检查公理依赖。含 `sorryAx` 的依赖仍有未完成的证明。
