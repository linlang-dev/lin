# Lin 核心语言规范与设计边界

本文件定义新版 Lin（应用级语言定位）的**唯一核心规范**与**不可突破的设计红线**。
任何新增特性若与本规范的红线冲突，默认拒绝进入核心编译器。

## 1. 定位与目标

- **目标定位**：现代、编译极快、心智负担低的应用级语言（服务端、CLI、工具链、编译器与通用应用）。
- **核心原则**：
  - 优先声明式、局部可判定、单次检查的语言规则，避免指数级回溯与编译期求值黑洞。
  - 用 **GC + 简单值语义** 替代复杂借用/生命周期证明。
  - 用 **Source Generator 编译器插件** 替代全功能 CTFE、宏与重型运行时反射。

## 2. 数据模型与内存模型

- **值类型 `struct`**：默认按值拷贝、栈分配友好，适合基础数据结构与小对象；支持具名结构（`struct Point { x: I64; y: I64 = 0 }`）、位置元组结构（`struct Pair(I64, String)`，按 `.0`/`.1` 访问）与匿名结构类型（`struct(I64, String)`、`struct{ a: I64; b: String }`）；**值构造字面量**统一使用 `.{ ... }` 与 `.( ... )`（禁用 `struct(...)`/`struct{...}` 作为值表达式）：在拥有局部期望类型（`let` 注解、函数实参、字段、`return`、`if`/`match` 分支、`==`/`!=`）时 O(1) 贴合目标具名/泛型/匿名 `struct` 或 `Unit`（支持默认值填充与字段校验），无期望类型时非空默认推导为匿名 `struct(...)`/`struct{...}`，空 `.()`/`.{}` 默认为 `Unit`；具名结构字段支持可选默认值、字段注解（`@Attr`）、`pub` 修饰与可选 `let` 不可变修饰（`let id: I64` / `pub let id: I64` / `struct Tag(pub let I64)`；字段默认随宿主可变，禁止写显式 `var`）；匿名结构采用结构等价（具名匿名结构按声明顺序匹配字段名与类型），字段恒为 `pub`、不可变标记为禁止（随宿主绑定可变性）且无默认值/注解；0 字段匿名结构 `struct()` 与 `struct{}` 统一归一化为 `Unit`（等价于 `Unit` 值 `.()` / `.{}`），具名空结构 `struct Empty {}` 仍为独立标称类型，且不支持 `struct Empty;` 无花括号声明；字段均支持等值比较的纯值 `struct`（含匿名结构）默认支持结构相等 `==` / `!=`（具名结构允许显式 `def T: Eq` 覆盖）。
- **代数数据类型 `enum`**：与 `struct` 完全对称，支持无载荷变体（`Quit`）、位置载荷变体（`Resize(I64, I64)`）与具名载荷变体（`Click { x: I64; y: I64 = 0 }`，支持默认值）；无载荷 `enum` 支持显式声明底层整数宽度与变体判别值（如 `enum(U32) FileMode { Read = 1; Write = 2 }`，默认从 `0` 自增），显式用 `mode as U32` 读取底层整数，并由编译器生成安全校验构造 `FileMode.FromRaw(n: U32) -> ?FileMode`（禁止不检查的整数强转破坏穷尽性）。支持**穷尽 `match` 模式匹配**（含字面量、`_`、`|` 或模式、`if` 守卫、嵌套 `.Variant`/`.()`/`.{}`/`[a, b, ...rest]` 序列模式、`if let` / `for let` 与 `let` 不可失败解构：`.` 元组/结构体严格匹配或显式 `...`、`let [a, b]` 仅限 `Array[T, N]`；模式与解构绑定保持不可变，不引入 `if var` / `for var` 或解构内部 `var`）；在存在局部期望类型的语境（`match`、`return`、带类型 `let`、赋值、函数实参、`==`/`!=`）中支持 `.Variant` / `.Variant(...)` / `.Variant{ ... }` 隐式枚举成员（O(1) 局部确定，无期望类型时报错，不做全局回溯）；同样在载荷均可比较时默认支持结构相等 `==` / `!=`。
- **`Option`、`Result` 与透明类型别名**：
  - 类型层统一推荐使用前缀 **`?T`**（⇔ `Option[T]`）与中缀 **`T ! E`**（⇔ `Result[T, E]`，`!` 优先级低于 `^`、`*` 与 `?`），并支持 `(T)` 括号分组消除嵌套歧义（如 `?(I64 ! String)`、`^(A ! B)`、`*(A ! B)`、`(A ! B) ! C`；底层仍保留 `Option[T]`/`Result[T, E]` 枚举名用于无预期类型显式构造与通用类型表示）；控制流采用 Kotlin 空安全链 **`?.` / `?[i]`**、惰性兜底 **`??`** 与 Zig 式同构早退 **`try expr`**（单目高优先级前缀，同 `unsafe expr`）。
  - 支持上下文关键字 **`type Alias = Target`**（与 `type Alias[T] = Target`）定义纯透明类型别名（O(1) 展开、同 `TypeId`、禁止 `def Alias`，保留 `type` 作为字段名和局部变量名零冲突）；独立 ID 新类型使用单字段 `struct Path(String)`。
- **GC 托管引用 `^T` 与 `box` 堆分配**：
  - 不引入 `class` 与类继承，多态统一通过 `trait` 表达。
  - 需要引用语义、共享可变状态或递归结构（链表、树等）时，使用 GC 托管引用 `^T`（支持 1 层自动解引用 `StripRef` 读写字段与调用方法、外层元方法优先与 `(*p).Method()` 显式内层调用，不允许用户写 `def ^T` 或对 `^T` 做指针算术）。
  - 托管堆分配统一使用 **`box Expr`**（如 `box Point{...}`、`box Point.New(...)`、`box p`、`box [1, 2, 3]`、`box Array.Zero()`，期望类型 `^U` 穿透至子表达式），彻底消除与 `.New()` 构造器或 `&` 取址的混淆；安全世界中不再保留一元 `&`。
  - 标准库容器（`List[T]`、`Map[K, V]`、`Set[T]`）及并发原语（`Sender[T]`、`Receiver[T]`、`Channel[T]`、`Mutex[T]`）本质上为内部持有 GC 堆成员的轻量值句柄，赋值与传参自然呈现引用语义、无 CoW 陷阱，构造时直接写 `List[I64].New()` 无需再包一层 `box`。
- **Tracing GC**：
  - 内存安全由运行时 **并发三色标记-清除 GC**（精确栈图 + 混合写屏障）兜底，物理上消除悬垂指针与 UAF，无需 `weak` / 循环引用心智负担；底层裸跑场景可通过 `bare = true` / `--bare` 彻底剥离 GC 与调度器。
  - `var` 参数提供简单的原位修改能力（类似 C# `ref`）：形参默认不可变（禁止写显式 `let` 参数），只有需要原位修改时写 `var x: T` 或 `var self`；非 `self` 的 `var` 参数在调用点**必须显式写 `var <lvalue>`**（`SEM056`），禁止传入右值、`let` 绑定或 `struct` 的 `let` 字段（`SEM016`）；内存安全由 GC 保障，不需要跨函数借用来源证明。
- **类型转换与边界（`as` vs `.Cast` vs 库构造）**：
  - `expr as T`（所有合法 `as` 转换均为安全纯值/位模式转换，从不访存、从不伪造 GC 托管引用 `^T`，无需 `unsafe`）：用于数值标量互转、`Bool as <Int>`、`Char as <Int>`、`U8 as Char`、无载荷 `enum as <Int>`、`T as dyn Trait` 显式装箱 / `^T as dyn Trait` 零拷贝转换（`@NoGC` 下禁止值装箱 `T as dyn Trait`），以及裸指针 `*T` / `CFunc[F]` 与 `*U` / `CFunc[G]` / 整数地址之间的互转（真正的内存风险全部收敛在 `*p`、`p[i]`、`p.field`、`p.Method()`、`alloc.Free`、`CFunc` 调用与 `@Extern` 调用等 `unsafe` 访存/执行边界）。
  - 裸指针重解释与地址互转统一使用 `as`（不设冗余的 `FromAddr` / `ToAddr` / `Cast` 方法）；校验可能失败的转换（如整数转 `Char`、文本解析）由标准库具名函数承担，不引入类似 `From[T]` 的多实现泛型转换 Trait。
- **确定性外部资源释放**：使用 `defer` 配合标准库 `Close` 接口管理文件、锁、网络连接等非内存资源，不引入 RAII `Drop` 自动析构链。

### 类型转换矩阵（覆盖审计基线）

| 源类型 | 目标类型 | 转换方式 | 约束与说明 | 状态 |
|---|---|---|---|---|
| 数值标量（固定宽整数 / `ISize` / `USize` / `std.ffi` C 整数 / `F32` / `F64`） | 数值标量 | `x as T` | 安全值转换（二进制补码截断与 IEEE-754 浮点舍入） | 已实现 |
| `Bool` | 整数（`<Int>`） | `b as I64` | `false -> 0`、`true -> 1` | 已实现 |
| 整数（`<Int>`） | `Bool` | 禁止 `as` | 显式写 `x != 0`（`SEM050` 拦截） | 已禁止 |
| `Char` | 整数（`<Int>`） | `c as U32` / `c as I64` | `Char` 为 32 位 Unicode 标量 | 已实现 |
| `U8` | `Char` | `b as Char` | `0..255` 恒为合法 Unicode 标量 | 已实现 |
| 其他整数（`I64` / `U32` 等） | `Char` | `Char.FromCode(n)`（`import std.strings`） | 禁止 `as`（`SEM050`）；校验 Unicode 标量返回 `?Char`（底层 `unsafe Char.FromCodeUnchecked`） | 已实现 |
| 无载荷 `enum` | 整数（`<Int>`） | `e as U32` / `e as I64` | 读取枚举 `.tag` 或显式底层整数判别值 | 已实现 |
| 整数（`<Int>`） | `?enum(Int)` | `FileMode.FromRaw(n)` | 安全校验构造 `?E`，禁止不校验 `as` 强转进枚举 | 已实现 |
| 带载荷 `enum` / `struct` | 整数（`<Int>`） | 禁止 `as` | 用 `match` 解构或读字段（`SEM050` 拦截） | 已禁止 |
| 具体类型 `T` / `^T` | `dyn Trait` | `x as dyn Trait` / `p as dyn Trait` 或期望类型隐式转换 | `def T: Trait` 成立；值类型 `T` 触发 GC 装箱（`@NoGC` 禁用，`SEM041`），`^T -> dyn Trait` 零拷贝 | 已实现 |
| `dyn Trait` | 具体类型 `^T` | `d.Downcast[T]() -> ?^T` / `d.Is[T]() -> Bool` | 基于 vtable `type_id` O(1) 比对（无字段元数据表），返回 `?^T` 安全解构 | 已实现 |
| `*T` / `CFunc[F]` | `*U` / `CFunc[G]` | `p as *U` | 安全位模式转换（解引用/调用时强制 `unsafe`），满足 `@NoGC` | 已实现 |
| `*T` / `CFunc[F]` | `I64` / `USize` / `<Int>` | `p as USize` | 安全地址数值读取，无需 `unsafe`，满足 `@NoGC` | 已实现 |
| `I64` / `USize` / `<Int>` | `*T` / `CFunc[F]` | `a as *T` / `a as CFunc[F]` | 安全位模式构造（解引用/调用时强制 `unsafe`），满足 `@NoGC` | 已实现 |
| `let`/`var` 左值（栈变量/字段/定长数组元素） | `*T` | `unsafe &x` | 零分配取物理地址，仅在调用栈帧有效，满足 `@NoGC` | 已实现 |
| `^T` / `String` / `List[T]` | `*...` | `pin (x) { unsafe x.AsPtr() }` | 托管对象须位于 `pin` + `unsafe` 内防止被提前回收（局部栈 `Array[T, N].AsPtr()` 仅需 `unsafe`） | 已实现 |
| `*T` / `I64` | `^T` | 禁止转换 | 隔离托管与非托管堆，杜绝悬垂 `^T` | 已禁止 |
| `Array[T, N]` | `Slice[T]` | `arr.AsSlice()` | 零拷贝值视图，满足 `@NoGC` | 已实现 |
| `String` | `*U8`（`\0` 结尾 C 字符串） | `unsafe ffi.ToCString(s)` | 堆分配并拷贝加 `\0`，需 `unsafe Free` | 已实现 |
| `*U8` / `*CChar` | `String` | `unsafe ffi.StringFromC(p)` / `StringFromBytes(p, n)` | 拷贝进 GC 托管 `String` | 已实现 |
| 整数 / 浮点 / `Bool` / `Char` | `String` | `x.ToString()` / `I64ToString` | 标量、浮点、`Bool`、`Char` 的 `.ToString()`（`std.strings`）与 `I64ToString`（`prelude`）已实现，无隐式 `ToString` | 已实现 |
| `String` | 整数 / 浮点 | `I64.Parse(s)` / `U64.Parse(s)` / `F64.Parse(s)` | 返回 `?T`（`std.strings`，含溢出与格式校验） | 已实现 |

## 3. 泛型与 Trait

- **声明式 `[T]` 泛型**：
  - 类型、函数与方法均支持 `[T]` 泛型参数（例如 `struct Box[T]`、`fun Map[T, U](...)`、`list.Map[U](...)`），其中 `struct`/`enum` 自身不支持 `where`，约束写在 `fun`/`def`/`trait` 上；支持显式函数值实例化（`Identity[I64]`）、跨模块显式泛参（`mod.Box[T]`）与顶层非泛型函数一等值传递。
  - 支持有限制泛型 Trait（`trait Iter[T]`、`trait Handler[Req, Resp]`，配合 `where` 约束与 `dyn Handler[Req, Resp]`）及 `Trait` 方法默认实现体；`def Type: Trait {}` 在声明处强校验缺失方法与签名匹配。
  - 泛型定义在**声明处按 Trait 约束单次类型检查通过**，调用点只做签名实例化，不再每次实例化重跑函数体类型检查。
- **Trait、运算符、扩展方法与孤儿规则**：
  - 支持 `trait` 声明（支持 `trait Sub: Super1, Super2 {}` 前置约束蕴含与 `where` 传递展开，禁止循环继承；`dyn Sub` 平铺父 Trait 方法，不做多继承 `dyn` 向上转型）、`def Type {}`（支持方法与 `pub const` 关联常量，及块级 `@When`）、`def Type: Trait1, Trait2 {}`（支持同目标同条件的多 Trait 合并实现，每对 `(Type, Trait)` 仍全局唯一，`SEM062`）、`where T: Eq & Hash` 交集约束（支持 `T: A & B, U: C`）以及 `dyn Trait` 动态分派（同文件内 `def Type` 唯一、`SEM062`）。
  - **自定义运算符边界**：仅开放同类型固定签名的内置 0 泛参运算符 Trait——`Eq`、`Ord: Eq`（`Cmp(self, other: Self) -> Ordering` 驱动 `< <= > >=` 并在泛型约束中自动蕴含 `Eq`）、`Add`/`Sub`/`Mul`/`Div`/`Rem`/`Neg`、`BitAnd`/`BitOr`/`BitXor`/`BitNot`（复合赋值 `+=` 等直接降糖复用；`<<`/`>>` 仅限内置整数且区分算术/逻辑右移）；**不开放自定义 `Index` Trait，不为 `Map` 增加 `m[k]`**（含 `Self` 参数的 Trait 仅限静态泛型约束，禁止装箱为 `dyn`）。位标志类型通过 `struct Flags(U32)` + `def const` + 位运算 Trait 表达，不破坏普通 `enum` 的互斥穷尽语义。
  - **方法扩展与孤儿边界**：`def Type: Trait {}` 严格遵守孤儿规则（仅允许在定义 `Type` 或定义 `Trait` 的模块内实现，禁止跨模块污染全局连贯性，且禁止 `def[T] T: MyTrait` 泛化覆盖，`SEM052`）；普通 `def Type { ... }` 允许为外部导入类型或内置基元类型（`String`、`Char`、`I64` 等）扩展实例方法与关联方法，且**仅在当前模块或显式 `import` 该扩展模块的调用作用域内生效**（固有方法优先，多模块同名扩展冲突直接报 `SEM051` 歧义错误）。
  - 所有泛型参数默认 **100% 不变（Invariant）**，不引入 `in` / `out` 协变逆变，也不引入关联类型投影（`I::Item`）。
- **减少 Derive 膨胀**：
  - 值类型和 `*T` 默认可直接按值传递，无需 `Copy` / `Clone` derive。
  - 类型身份由纯编译期常量 `TypeName[T]() -> String` 与 `TypeId[T]() -> U64` 提供（无字段级运行时反射元数据表），调试与格式化统一使用 `ToString`、`${...}` 与 Source Generator（`@Serialize`）。
  - 纯值 `struct` / `enum` 默认支持结构 `==` / `!=`。

## 4. 表达式、Lambda 与注解

- **基础控制流与函数参数**：`if` / `else`、`for`（支持 `label: for ... { break label; continue label }` 循环标签，迭代范围覆盖 `List`/`Slice`/`Array`/`Set`/`Map` 与 `Iter[T]`；不引入 list comprehension）、`match`（以及 `select` 均不截获 `break` / `continue`）、`return`、`break`、`continue`、`defer`、`?T`、`T ! E`、隐式/匿名结构字面量 `.{ ... }` / `.( ... )`（匿名元组类型保持显式 `struct(A, B)`，不做 `(A, B)` 简写）；函数体与块表达式支持末尾表达式隐式返回（零开销，等价于 `return`）；不做函数参数默认值与具名实参；**禁止隐式丢弃非 `Unit` 非发散表达式的返回值**，统一显式写 `_ = expr`（禁止 `let _ = expr`）。
  - **Lin 类型安全可变参数（`name: ...T`）**：仅允许作为普通函数、方法、泛型函数与 Trait 方法的最后一个形参（禁止与 `var` 同用），在签名与函数体内精确等价于 `Slice[T]`（2 字 `{data, len}` 只读连续视图）；调用点将实参栈上零拷贝打包为 `Slice[T]`（标量满足 `@NoGC`），或通过 `...expr` 作为唯一可变参数槽位实参将既有 `Slice[T]` O(1) 零拷贝展开转发。
- **字符串、字符与数值字面量**：
  - 单行字符串 `"..."` 与多行三引号 `"""..."""`：普通 `"` 禁止未转义换行，触发精准行尾报错；`"""..."""` 首行紧跟换行、闭合 `"""` 独占一行并作为公共缩进基准自动去缩进，支持行尾 `\` 续行抑制换行，内部 `"` / `""` 免转义；常规转义支持 `\n`/`\r`/`\t`/`\\`/`\"`/`\'`/`\$`/`\0`、`\xNN`（两位十六进制字节）与 `\u{H...}`（1–6 位十六进制 Unicode 标量）。
  - 扩展分隔符 `#"..."#` 与 `#"""..."""#`（支持任意 `N >= 1` 个 `#` 以规避内部定界符冲突）：单独的 `\` 与 `${` 按字面保留；仅 **`\` + `N` 个 `#`** 触发转义/续行（如 `\#n`、`\#"`、`\#\`、`\#xNN`、`\#u{...}`）。
  - 字符串内插 `${expr}`（扩展串中为 `$` + `N` 个 `#` + `{expr}`，如 `$#{expr}`）：只识别 `${` 而不劫持裸 `$`（`"$100"` / `"$HOME"` 原样保留）；支持 `String`、`Bool`、`Char`、所有整数/浮点类型、`dyn ToString` 以及任何实现了 `ToString(self) -> String`（含 `def T: ToString` 与作用域扩展）的类型；因涉及堆分配构建，`@NoGC` 下禁止使用内插（`SEM041`），不可格式化类型报 `SEM057`。
  - 字符字面量 `'...'` 与字节字面量 `b'...'` / `b"..."`：`'...'` 表示 32 位 Unicode 标量 `Char`（标准库统一使用 `Char` / `String.Chars()` / `StringBuilder.AppendChar(c: Char)`，字节追加独立使用 `StringBuilder.AppendByte(b: U8)`），原生支持完整 UTF-8 多字节字符以及 `\n`/`\r`/`\t`/`\\`/`\'`/`\"`/`\$`/`\0`/`\xNN`/`\u{H...}` 转义；`b'...'` 固定为 `U8`（仅允许单字节 ASCII 与单字节转义/`\xNN`，禁止多字节 UTF-8 与 `\u{...}`）；`b"..."`（及原始字节串 `b#"..."#`）默认为只读 `Slice[U8]`（静态区零拷贝、`@NoGC` 兼容，期望类型为 `Array[U8, N]` / `Array[U8, _]` 时贴合定长数组，禁止 `${expr}` 内插与 `\u{...}`）。
  - 文档注释：`///` 为紧随声明/字段/变体/方法的条目文档，`//!` 为模块/文件顶部文档，挂载于 AST 供 `lin lsp` 悬停提示与文档工具提取（零类型检查开销）。
  - 数值字面量：支持十进制、**严格小写前缀** `0b`（二进制）、`0o`（八进制，禁用 `0O` 防视觉误导）、`0x`（十六进制），支持 `_` 分隔符；浮点支持十进制科学计数法（`e`/`E`）与十六进制二进制幂浮点（`0x1.8p-1` / `p`/`P`）；支持显式类型后缀（`i8`/`i16`/`i32`/`i64`/`isize`、`u8`/`u16`/`u32`/`u64`/`usize`、`f32`/`f64`）校验与类型推导（无后缀整数字面量默认推导为 `I64`，在具有明确整数期望类型或二元运算另一侧为已知整数类型时按值域自动适配目标类型并做编译期溢出校验；无后缀浮点默认 `F64`）；嵌套位置元组下标 `.0.1` 自动拆分为连续索引。
- **Lambda 与闭包**：
  - 支持 `=> expr`、`x => expr`、`(x: I64, y: I64) => expr` 以及调用末尾的 trailing lambda（`items.Map { x => x + 1 }`）；函数类型 `(A, B) -> Ret` 与 Lambda 支持 **`var` 参数**（与非 `var` 签名严格区分，`var` 形参禁止被内层闭包捕获）。
  - 非 trailing 位置统一使用箭头形式（`x => { ... }`），不提供冗余块 lambda 双轨语法。
  - 闭包由 GC 托管环境并自动按词法作用域捕获外层变量，无需显式 `with(...)` 捕获列表，也不再区分 `once` / `share` / `move` / `escape` 捕获修饰。
- **分隔符规则**：所有 `{ ... }` 块内（语句块、`struct`、`enum`、`trait`、`def`、`match`、`select`、结构体字面量）换行即分隔，同行使用 `;` 分隔，禁止使用 `,`；所有 `(...)` 与 `[...]` 内统一使用 `,` 分隔（允许尾逗号）。
- **模块、包、可见性与测试组织**：
  - **目录即模块（Module）**：同目录内的 `.lin` 文件共同构成一个模块，模块名由目录名自动决定（要求为合法标识符），文件头**不写 `package` 声明**，`import` 声明必须全部位于文件顶部；支持命名空间导入（`import std.os`、`import std.os as o`）与显式选择性导入（`import std.os { Args; Exit as OsExit }`，不支持通配符 `*` 及 `pub import` 重导出）；新增包内跨子目录上下文可见性修饰符 **`internal`**（同 `[package]` 内跨子目录可见、跨包不可见）。
  - **依赖版本**写在 `lin.toml` 的 `[dependencies]` 中。`"owner/name" = "^1.2.3"` 按短名导入，`alias = { pkg = "owner/name", version = "1.2.3" }` 按别名导入。同一导入名只能指向同一个包和满足各引用约束的版本。精确版本匹配完整标签，`^` 固定到首个非零分量，`~` 固定主次版本，`*` 选择最高稳定版。`lin.lock` 锁定索引、来源、版本与提交。`lin fetch` 复用匹配的锁，`lin update` 在约束内重新解析。
  - **字段封装与命名规范（按角色分层，不随 `pub` 改变大小写）**：
    - 类型、`trait`、`enum` 变体与函数/方法（无论是否 `pub`）统一使用 `PascalCase`（底层私有 `@Extern` C 符号桩除外）；
    - 结构体字段（无论是否 `pub`）、形参、局部变量与函数值绑定统一使用 `camelCase`；`const` 统一使用 `SCREAMING_SNAKE_CASE`。
    - 结构体字段默认模块私有（不引入 `property`，需要封装演进的类型通过私有字段 + `PascalCase` 方法暴露契约）；跨模块禁止读写非 `pub` 字段及直接字面量/位置构造包含非 `pub` 字段的结构体（`SEM031`）。
  - **测试与基准测试（`@Test` / `@Bench`）**：使用 `@Test`（`t: ^testing.Test` 或无参）与 `@Bench`（`b: ^testing.Bench` 或无参）注解标记测试与基准函数，**仅凭注解发现、不限制函数名前缀**（无需强制 `Test*`/`Bench*`），推荐放在同目录 `*_test.lin` 文件中（非 `lin test` / `lin bench` 构建时自动剥离/跳过，零产物体积开销）。
- **强类型注解（Attributes）**：统一使用 `@Attr` / `@Attr(args...)` / `@mod.Attr(args...)` 语法（支持位置参数与具名参数，参数须为编译期常量），通过 `@Attribute`（含 `pub targets: Slice[AttrTarget] = [.All]` 与 `pub allowMultiple: Bool = false` 校验作用域与重复次数）定义自定义注解（字段仅允许编译期常量标量、`String`、无载荷 `enum` 或常量切片 `[...]`，支持默认值区分必填/可选）；内置注解（`@Attribute`、`@Test`、`@Bench`、`@NoGC`、`@Bare`、`@Unsafe`、`@PanicHandler`、`@Extern`、`@Export`、`@When`、`@ReprC`、`@ThreadLocal`、`@Intrinsic`、`@Serialize`、`@Interrupt`、`@Align`、`@Section`、`@Embed`、`@Inline`、`@Deprecated`）与平台/目标枚举（`TargetOS` / `TargetArch` / `BuildMode` / `AttrTarget`）统一声明在 `core.prelude` 中，语义检查强制校验注解已声明、目标位置、参数类型与必填项合法。
- **平台条件编译（`@When`）与目标能力位**：`When` 是标准单字段注解 `pub struct When { pub cond: Bool }`（`allowMultiple: true`），配合编译期常量命名空间 `BuildTarget`（`BuildTarget.OS`：`TargetOS`、`BuildTarget.ARCH`：`TargetArch`、`BuildTarget.IS_UNIX`：`Bool`、`BuildTarget.POINTER_WIDTH`：`I64`、`BuildTarget.MODE`：`BuildMode`、`BuildTarget.IS_TEST`：`Bool`，以及 3 个正交能力位 `BuildTarget.HAS_GC` / `BuildTarget.HAS_THREADS` / `BuildTarget.HAS_OS_IO`：`Bool`），使用原生布尔表达式编写条件（如 `@When(BuildTarget.OS == .Windows)`、`@file:When(BuildTarget.HAS_OS_IO)`、`@When(BuildTarget.HAS_THREADS)`），支持文件级、模块顶层声明及 `def` 块级标注，在语义分析前 O(N) 线性剪枝（并先于 `SEM062` 唯一性校验）；目标不满足 `HAS_THREADS` 时使用 `spawn`/`select`/`<-` 或引用被 `@When` 裁剪的模块/符号均在语义期明确报 `SEM065`（附带所需条件）；`lin doc` 自动标注 `Requires: HAS_*` 能力标签，LSP 对未激活的 `@When` 声明输出 `Hint` + `Unnecessary` 灰显提示。
- **绑定与常量性（`const` / `let` / `var`）**：
  - `const`：编译期常量（纯值标量/`String`），允许位于模块顶层、`def` 关联常量或局部；整数 `const` 字面量及简单四则折叠可直接用于定长 `Array[T, N]` 长度。
  - `let`：运行期不可变绑定，禁止重赋值（`x = ...`）以及对值类型结构体/定长数组的字段或元素写入（引用句柄 `*T`、`List`、`Map` 内部状态可变）；在 `struct` 字段声明上作为可选修饰符（`let id: I64`），表示构造后禁止单独写入或传给 `var` 参数（`var` 宿主整体重赋值仍允许）。
  - `let`：局部不可变绑定；模块顶层支持并发安全同步类型（`core.atomic.*`、`Mutex[T]`、`Channel[T]`、`SpinLock`、`OnceFlag`、`Once[T]`、`WaitGroup` 及仅由其组成的 `struct`）的不可重绑定安全全局声明（无需 `unsafe`，非并发安全类型报 `SEM047`）。
  - `var`：运行期可变绑定；**模块顶层禁止裸 `var`**，底层 Runtime/普通全局可变状态必须显式声明为 `unsafe var` 且读写必须在 `unsafe` 内；在函数参数声明与非 `self` 调用实参上作为显式可变引用修饰（禁止用于 `struct` 字段声明）。

## 5. 标准库核心命名

- 文本：`String`（Go 风格双字 `{ data, len }` 16B/8B UTF-8 约定只读字节视图，无冗余 `heap` 字段与尾部 NUL 填充、与 `Slice[U8]` 布局完全同构：`Slice` 为全场景 O(1) 零拷贝切片且不因 UTF-8 边界 panic，由 Span 页表 GC 统一按扁平指针偏移识别 `.rodata` 字面量与堆内偏移指针；`ByteAt(i) -> U8` 按字节索引，`GetByte(i) -> ?U8` 提供安全边界检查，`Chars()` 对非法序列以 `U+FFFD` 容错解码，内置 `StartsWith` / `EndsWith` / `Bytes() -> Slice[U8]`；`std.strings` 另提供 `Clone` 显式深拷贝断开母串引用、`IsValidUtf8() -> Bool` 按需严格校验以及 `U8` / `Char` ASCII 辅助方法）、`StringBuilder`（惰性分配、`Build()` O(1) 零拷贝移交底层缓冲区并在后续 `Append*` 时写时复制，含 `AppendByte(b: U8)` 与 `AppendChar(c: Char)`）
- 容器与序列契约：`List[T]`（动态增长列表，引用语义）、`Array[T, N]`（字面量定长值数组，栈/内联分配、满足 `@NoGC`、支持 `[a..b]`/`.AsSlice()` 零拷贝视图或 `unsafe` `.AsPtr()`，不做 const generics）、`Slice[T]`（严格只读 2 字 `{data, len}` 连续视图，支持 `[a..b]` 二次切分，无 `cap` 不可扩容与原位改元素，不做 `MutSlice[T]`；Span 页表 GC 原生扫描 `Slice[T]` 基址与引用元素以保活堆源/多维切片且 O(1) 跳过栈与 `.rodata` 地址，完全兼容 `@NoGC` / `bare`；编译期零生命周期标注在调用点传播栈源标记并禁止栈源或未知形参 `Slice` 逃逸至返回值、堆容器、全局变量或闭包 `SEM077`）、`Map[K, V]` / `Set[T]`（支持自定义实现 `Eq` + `Hash` 的键类型）、惰性序列 **`Seq[T]`**（具体泛型实现 `Iter[T]`）与通用原地修改接口 **`trait MutSeq[T]`**（覆盖 `List` / `Array` / `list.SubMut`）；资源句柄（`std.net`、通道与流式 I/O）统一接入 `Close`；非托管标准库 **`std.alloc`** 提供 OS 堆分配/释放原语 `alloc.Alloc[T](n)` / `alloc.Free(p)` 与 `trait Allocator`（`Alloc`/`Free`/`Realloc`，内置 `System` / `Arena` / `FixedBuffer` / `Pool`，纯 `*T` + `@NoGC` + `defer Close`）；零 OS 并发原语 **`core.atomic`** 提供 `Bool`/`I32`/`U32`/`I64`/`U64`/`Ptr[T]`（支持内部可变性，全 6 后端硬件原子降级）与 `Fence()`；托管引用统一写作 `^T`，裸指针统一写作 `*T`（语言表面不暴露 `Ref[T]` / `Ptr[T]` 泛型名）。
- 并发原语模型：**`spawn expr`** / **`spawn { ... }`** 返回 **`Task[T]`**（`t.Join() -> T`，内部未捕获 `panic` 在 `Join` 重抛；崩溃转值使用 `spawn recover { ... }` 得 `Task[T ! String]`）；**`Sender[T]` / `Receiver[T]` / `Channel[T]`** 统一通过阻塞操作符 **`<-`**（`<-rx -> ?T`、`tx <- val -> Unit ! ChanSendError`，取消阻塞 `.Recv()`/`.Send()` 方法）、非阻塞三态 **`TryRecv` / `TrySend`** 与幂等 **`Close`** 协同；安全全局懒初始化使用 **`std.sync.Once[T]`**；多路通道选择 **`select { <-rx [if cond] { ... }; let v = <-rx { ... }; tx <- val { ... }; let sr = tx <- val { ... }; _ { ... } }`**。
- 统一集合字面量与关联构造：
  - 序列字面量 `[e1, e2, ...]`（及空 `[]`）：无上下文非空默认构造 `List[T]`；在拥有局部期望类型（`let` 注解、函数实参、结构体字段、`return`、`if`/`match` 分支）时按 O(1) 目标类型下推构造 `List[T]`、`Set[T]`、`Slice[T]`（栈上零拷贝，`@NoGC` 兼容）或 `Array[T, N]`（栈上值数组，编译期校验长度等于 `N`，`@NoGC` 兼容）；空 `[]` 必须有明确目标容器元素类型（否则报 `SEM059`）。
  - 映射字面量 `["k1": v1, ...]`（及空 `[:]`）：构造 `Map[K, V]`，无上下文非空由首对键值定型，空 `[:]` 须有 `Map[K, V]` 上下文（`SEM059`）。
  - 局部变量右值为集合字面量时，类型注解允许省略可推导的泛参或长度（如 `let s: Set = [1, 2]`、`let sl: Slice = [1, 2]`、`let arr: Array = [1, 2]`、`let buf: Array[U8, _] = [1, 2]`、`let empty: Array[I64, _] = []`、`let mp: Map = ["a": 1]`）；无字面量右值或声明签名位置禁止省略（`SEM059`）。
  - 容器关联方法按目标/实参省略泛参：`Array.Zero()`、`List.New()`、`Map.New()`、`Set.New()`、`Channel.New(...)`、`atomic.Ptr.Null()`（按期望类型补全），`alloc.Free(p)` 与 `Mutex.New(val)`（按实参正向推导）；可空指针与可空 C 函数指针统一使用 `?*T` / `?ffi.CFunc[F]` 与 `.None` / `.Some(...)`（零开销 8 字节空指针 Niche，直接 FFI-safe），已彻底移除 `Ptr.Null()` / `Ptr.IsNull(p)` / `CFunc.Null()` / `CFunc.IsNull(f)` 以及冗余的 `Array[T, N].Of(...)`、`Ptr.Of(...)`、`Ptr.Alloc`/`Ptr.Free` 及 `FromAddr`/`ToAddr` 写法，统一使用 `[...]`、`Array.Zero()`、`std.alloc`、`as` 与 `unsafe &lvalue`。
- 基础类型：`Option[T]`（内置 Niche 布局优化：`?^T` / `?*T` / `?CFunc[F]` 与托管容器句柄按 8B 空指针编码且 `?*T` / `?CFunc[F]` 直接为 FFI-safe、`?String` / `?Slice[T]` 按 `len = -1` 压缩为 16B、`?Char` 4B、`?Bool` 1B）、`Result[T, E]`、`Unit`
- 通用标识与类型擦除：`Any`（所有具体类型自动满足的空标记 Trait，配合 `d.Is[T]()` / `d.Downcast[T]()`）、`TypeName[T]()`、`TypeId[T]()`（无 `std.reflect` 运行时反射表）

## 6. 元编程：Source Generator 插件

- 序列化（JSON/TOML/Protobuf）、引擎绑定（如 Godot GDExtension）、ORM、CLI 参数绑定等代码生成需求统一交由 **纯 Lin 编写的独立子进程 Source Generator 插件**（`lin.toml` `[[generators]]` 注册 + `std.gen` SDK），拒绝任意第三方脚本语言/Shell 任务以保持零外部依赖与确定性构建。
- 生成器统一分为两个阶段，共用内容哈希增量缓存、失效产物自动清理、防递归触发保护，以及 LSP 仅只读消费已生成产物（绝不在打开未知项目时静默执行生成器）的安全边界：
  - **`phase = "pre"`（外部输入 → Lin 代码）**：在源码收集前运行，消费声明的外部 `inputs`（如 `extension_api.json` / `.proto`）并输出至独立生成目录（自动加入模块搜索路径）。
  - **`phase = "sem"`（Lin 注解/语义 → Lin 代码，默认）**：在前端解析与首轮语义分析后运行，接收编译器导出的实验性只读语义快照 JSON（同时提供 `lin inspect --format json` 供调试与外部工具复查，含模块、导入、已解析类型、字段、方法、泛型、注解参数与原始源码行列号），返回生成的 `.gen.lin` 源码（自动纳入 `build`/`check`/`test`/LSP）及定位到原始源码行的诊断信息，做到零运行时反射开销、零编译器 ABI 耦合且支持跨平台交叉编译。

## 7. 底层逃生舱与 `@NoGC` 边界

在保持日常 95% 业务代码「默认 GC + 值类型 `struct`」简洁心智的前提下，为关键热路径优化、FFI、内嵌汇编与纯 Lin Runtime 提供显式隔离的底层能力（不引入跨函数借用证明，保持 O(N) 局部快速编译）：

- **`unsafe` 表达式与边界（Rust 2024 风格）**：支持 `unsafe { ... }` 块表达式（返回尾表达式值）与一元前缀 `unsafe expr`（同 `-`/`!`/`*`/`&` 优先级，紧密绑定后缀链与 `as`，不吞并二元运算符，如 `unsafe *p + 1` 等价于 `(unsafe *p) + 1`）。支持 `unsafe fun`（及 `pub unsafe fun`）声明带有前置契约的不安全函数，调用点必须在 `unsafe` 内；`unsafe fun` 函数体内部仍需显式使用 `unsafe` 包裹具体危险操作，保持最小化审计范围。
- **非托管裸指针 `*T` 与布局原语**：与托管引用 `^T` 对称，语言表面只存在 `*T`（含 `*ffi.CVoid` / `*Unit` 对应 C `void*`，纯 Lin 世界只保留 `Unit`，不暴露 `Ptr[T]` 泛型名，也不引入 `Void` 与 `ConstPtr[T]`），语义上为非空裸指针（可空指针统一写为 `?*T`，与 `?ffi.CFunc[F]` 同享 8 字节空指针 Niche 优化且直接 FFI-safe），诊断统一显示为 `*T`，零运行时封装开销；GC 绝对不扫描 `*T`。仅在 `unsafe` 内允许通过 `&lvalue`（禁止在 safe 代码中取裸指针，必须连同解引用一并置于 `unsafe` 边界内；支持 `let` 与 `var` 局部/字段/定长数组元素，禁止对顶层函数使用——C 函数指针统一使用 `ffi.CFunc.Of(MyFn)`）取物理栈/字段地址，并通过 `*raw` / `*raw = v`、与 `^T` 对齐的单层自动解引用 `raw.field` / `raw.field = v` / `raw.Method()`（已移除 `->`；`**T` 不做连续多层自动解引用，须显式写 `(*pp).field`）以及按元素步长缩放的 `p + n`、`p - n`、`p1 - p2 -> ISize`、`p[i]` / `p[i] = v`（禁止用于 `*Unit`/`*CVoid`）操作目标；`*T` 本身**零方法**（彻底避免与结构体成员重名），非托管 OS 堆分配与释放统一由 `std.alloc.Alloc[T](n)` / `std.alloc.TryAlloc[T](n) -> ?*T` / `std.alloc.Free(p)` 提供，重解释与地址互转统一走安全的 `as`（`p as *U`、`p as USize`、`addr as *T`）；`SizeOf[T]()` 与 `AlignOf[T]()` 为安全 `@NoGC` 布局原语。`Array[T, N]` 与无载荷 `enum(Int)`（如 `@ReprC enum(U32)`）在元素/底层类型为 FFI-safe 时同样为 FFI-safe，可直接嵌入 `@ReprC struct`。
- **托管与非托管严格隔离**：`^T`（GC 托管引用）与 `*T`（非托管裸指针）禁止隐式互转；`String` 是纯粹的 `{ ptr, len }` 视图，**不承诺 `\0` 结尾**（`(ptr, len)` 类 API 用 `pin` + `AsPtr` + `Len` 零拷贝传递，`\0` 结尾 C API 显式用 `ToCString` / `StringFromC` / `StringFromBytes` 转换）。托管对象临时移交底层接口时通过作用域 `pin` 保活；长期 GC 演进明确采用 **Go 式非分代、非移动并发三色标记-清除 + Size-Class 分页 + 混合写屏障**（在 Native / M:N 调度阶段落地，后续配合逃逸分析栈分配与 Span 页级批扫描降低访存开销，不做并发搬迁压缩与分代写屏障）。
- **C FFI（`@Extern("symbol", lib: "...")` 与 `std.ffi` C ABI 类型）**：复用注解 + 无函数体 `fun` 声明外部 C 符号与可选系统链接库（`lib` 由编译器自动收集并传递给链接器，配合 `@When` 按平台条件生效）；支持仅用于无函数体 `@Extern` 末位参数的无类型 C 可变参数 `, ...`（`SEM058` 约束至少含一个固定参数、禁止 `...expr` 展开，所有变参实参须通过 `IsFfiSafeType` 检查 `SEM043`）；`std.ffi` 提供平台相关 C ABI 类型（`CVoid`、`CChar`、`CShort`/`CUShort`、`CInt`/`CUInt`、`CLong`/`CULong`、`CLongLong`/`CULongLong`、`CSize`/`CSSize`、`CFunc[F]`（静态 API `CFunc.Of`，可空写作 `?CFunc[F]`，地址互转走 `as`）与 `CStr`），按目标平台 ABI（LLP64/LP64）直接映射原生整数宽度；调用 `@Extern` 函数必须在 `unsafe` 内，且 `@Extern` 默认满足 `@NoGC`（无需重复标注）。
- **控制流发散、`panic` / `recover` 与 `@NoReturn`（替代底类型 `Never`）**：不引入一等底类型 `Never` / `!` 及全局子类型统一；提供成对关键字 `panic expr`（要求 `String`，发散控制流）与 `recover { ... }` / `recover expr`（同 `unsafe` / `try` / `spawn` 块/前缀优先级，返回 `T ! String`，零 GC 闭包分配且支持 `@NoGC`），配合每协程独立的连续 Defer 栈（支持循环多次压栈、GC 追踪捕获快照及跨帧确定性 `defer` unwind；`defer` 内部发生 `panic` 时按弹出顺序由外层接管并继续清理余下 `defer`）；整数 `/` / `%` 除 0 与运行时越界统一进入 `lin_panic` 展开流程。`@NoReturn` 注解用于 `os.Exit`、FFI `@Extern` 及自定义永不返回函数，结合 `return`/`break`/`continue` 局部发散识别让早退分支自动跳过值类型合并。
- **`@NoGC` 局部约束与无运行时演进契约**：`@NoGC` 函数内禁止触发 GC 堆分配（`box`、闭包、GC 集合/映射字面量、容器/`StringBuilder`/`Seq` 等分配方法、字符串拼接/+=/内插、`spawn`/`Task`/`Channel`、值装箱 `T as dyn Trait` 等）及调用未标 `@NoGC` 的函数，由语义检查在单次线性遍历中校验，几乎零编译耗时开销；值类型 `?T` / `T ! E` / `try` / `match` / `defer` / `Array[T, N]` / `Slice[T]` / `b"..."` 及静态泛型 `[T]` 完全兼容 `@NoGC`。
  - **无 GC 与 `bare` 裸跑模式**：
    - **职责分层**：函数/文件级 `@NoGC` / `@file:NoGC` 专管“禁止 GC 堆分配”（普通有运行时程序热路径可自由使用）；包级与构建级统一使用 **`bare = true`**（`lin.toml`）与 **`--bare`**（CLI），表示**裸跑无运行时模式**——自动隐含 `@NoGC`、语义期禁用依赖运行时的 `Print`/`Println`/`Assert`（`SEM065`）、禁止依赖非 `bare = true` 的外部包（`PKG002`，`core.*` 自动放行），且构建时彻底不链接 GC、写屏障、Safepoint、StackMap 与 M:N 协程调度器。
    - **入口与崩溃接管**：`bare` 模式下沿用 `pub fun Main() -> I64`（裸机目标允许 `pub fun Main()`），退化为普通同步入口函数（非 Task）；`panic` 默认走硬件 trap（x86_64 `ud2` / ARM64 `brk #0` / WASM32 `unreachable` / RISC-V `ebreak`），并支持通过全局唯一的 `@PanicHandler` 注册自定义崩溃接管函数（有运行时模式下未捕获 `panic` 终止前同样触发，`recover` 捕获时不触发）。
    - **底层 `unsafe` 编写体验**：支持文件级 `@file:Unsafe` 与包级 `lin.toml` `unsafe = true`，令包/文件内部函数体默认处于 `unsafe` 上下文（不改变对外 API 的安全契约：外部调用 `pub fun` 仍安全，调用 `pub unsafe fun` 仍须显式 `unsafe`）；支持安全 `as` 裸指针/地址互转、`unsafe` 内指针 `+=`/`-=` 与 `VolatileRead`/`VolatileWrite`。
    - **库分层、裸机目标与零 libc 模式**：采用 **`core`（`bare = true` / 零 OS，含 `core.prelude`、`core.math`、`core.mem`、`core.bits`、`core.fmt`、`core.arch`、`core.mmio`、`core.atomic`、`core.sync`、`core.buf`、`core.embed`）+ `std`（有 OS，含 `std.prelude` 等）** 两层划分；裸机目标规范名为 `none`（如 `--target riscv32-none` / `riscv64-none` / `thumbv7em-none` / `wasm32-none`，向后兼容 `freestanding` 别名），已内置零外部工具链 **RISC-V 32（RV32IMFD）**、**RISC-V 64（RV64IMFD）** 与 **ARM Cortex-M（`thumbv7em-none` Thumb-2 + VFP）** 裸机后端，支持线性扫描寄存器分配（RV32/RV64 `s2..s11`、Cortex-M `r8..r11`）、64 位整数与硬件浮点（`F32`/`F64` 及大 `I64`↔`F64` 转换）、`--soft-float` 纯整数 IEEE-754 软浮点运行时与按需裁剪（适配无 FPU 的 Cortex-M3 / RV32IM）、静态数组/常量 `struct` `.rodata` 落盘、`@Section(".ramfunc")` RAM 执行段、死函数裁剪（DCE）与按需 64 位软算术 helper、Flash LMA → RAM VMA `.data` 启动搬运、`[memory]` 布局与 Flash/RAM 超限编译报错、`--size-report` 函数级体积与栈深报告，直出含 `.symtab` 与语句级 DWARF `.debug_line` 的 ELF、raw `.bin`、Intel HEX `.hex` 与 `.uf2` 固件；`lin.toml` 支持 `shared = true`（动态库）、`static = true`（静态库 `.a`/`.lib`）、`no_libc = true`（禁止引入外部动态 libc 符号的硬门禁，Linux x86_64 / AArch64 / RISC-V 64 / LoongArch64 完整运行时在无第三方 C `@Extern` 时默认直走纯 syscall 零 `libc.so.6` 静态 ELF64）与 `hot_update = true`（包级混合热更新开关，默认 `false`；仅在 `lin build --hot-update` 时对标记包插桩并产出 `.linmeta` 基线快照，通过 `lin patch` 生成经 SHA-256 校验与 ABI 静态检查的 `.lbc` 差量字节码，由 `std.hot` / C FFI 无 JIT 解释执行并支持 `OnReload` 刷新回调与 `lin run --hot-update --watch`）。
- **语言级 `pin` 作用域与内嵌 `asm`**：支持 `pin (a, b, ...) { ... }` 与 `pin (a, b, ...) expr`（同 `unsafe` 前缀优先级），在 Go 式非移动 GC 模型下作为词法级 GC 根保活边界（Keep-Alive Scope），保证目标对象在离开作用域（含嵌套调用期间，不含内层新建闭包或 `spawn`）之前不被回收，**不改变变量类型**（职责正交、零堆分配、满足 `@NoGC`）：
  - **目标约束**：`pin (...)` 仅接收含 GC 托管存储的对象（`^T`、`String`、`List[T]`、`Map`、`Set`、`Channel`/`Mutex`/`Task`、`dyn`/闭包及包含这些字段的复合类型）；禁止对标量、`*T`、`CFunc`、纯值复合类型调用（`SEM010`），并禁止直接 `pin (slice)`（`Slice[T]` 为非持有视图且无独立宿主头，需改为 `pin` 其宿主容器，`SEM040`）。
  - **`.AsPtr()` 与裸机原语**：`^T`、`String`、`List[T]` 调用 `.AsPtr()` 必须在 `unsafe` 且处于 `pin (...)` 作用域内（`SEM040`）；局部栈 `Array[T, N].AsPtr()` 仅需 `unsafe`（若宿主来自 `^T` 堆对象内部字段仍须在 `pin` 内）；移除无独立宿主追踪的 `Slice[T].AsPtr()`。内嵌汇编 `asm("...")` / `asm("...", "memory")` 强制在 `unsafe` 内调用且满足 `@NoGC`，各原生后端（x86_64 / ARM64 / Cortex-M / RISC-V）按受控指令表直接发射真实机器码（`nop`/`pause`/`yield`/`mfence`/`dmb`/`dsb`/`isb`/`fence`/`wfi`/`wfe`/`cpsid i`/`cpsie i`/`cli`/`sti`/`ebreak`/`bkpt`/`mret`、空屏障 `""` 以及 `.byte`/`.hword`/`.word` 原始指令编码逃生舱），不支持的汇编文本编译期报错；标准无 GC 基础库 `core` 提供 `core.arch`（CPU 原语与可嵌套临界区 `EnterCritical`/`ExitCritical`）与 `core.mmio`（`Reg8`/`Reg16`/`Reg32`/`Reg64`/`RoReg32`/`WoReg32` volatile 寄存器与位域封装）。
  - **裸机中断与布局注解**：`@Interrupt("SysTick")` / `@Interrupt("IRQ0")` / `@Interrupt(15)` 声明无参无返回值且隐含 `@NoGC` 的中断处理函数（Cortex-M 自动填充向量表与默认 `Default_Handler`，RV32/RV64 自动安装 `mtvec`、全量保存恢复 caller-saved 通用寄存器与 `f0`/`f1` 并以 `mret` 返回）；`@Align(N)`（2 的幂）控制 `struct` 与全局变量对齐；`@Section(".rodata" / ".ramfunc")` 控制段放置；`lin build --bare` 输出 Flash/RAM 占用摘要并在超限时报错。
  - **编译期资源嵌入 `@Embed`**：支持在顶层 `const` 上声明 `@Embed("path")` / `@Embed("path", optional: true)`（省略 `=` 初始值），路径相对当前源文件且禁止绝对路径与 `..` 越界，并自动联动构建/测试缓存失效与 `@When` 条件裁剪（未命中分支不读盘）：
    - **L1（单文件，全模式含 `bare` 通用）**：`const S: String` / `const B: Slice[U8]` 直接落 `.rodata`（裸机零拷贝进 Flash）。
    - **L2（目录 / glob 只读文件系统，零 GC）**：显式 `import core.embed`，通过 `@Embed("assets")` / `@Embed("assets/**/*.txt")` 绑定至 `embed.FS`，打包为单一 `.rodata` 只读索引块，提供纯 `@NoGC` 的 `Len()` / `Has(path)` / `Get(path) -> Option[Slice[U8]]` / `PathBytesAt(idx)`。

## 8. 硬红线（严禁引入核心编译器）

1. **无类型级任意计算**：禁止泛型 = CTFE indexer、禁止 `Type` 一等值、禁止 HKT、禁止 DT、禁止 `where for` 量词、禁止全功能 CTFE 解释器。
2. **无重型所有权/借用系统**：禁止 `own`/`co`/`share`/`weak`、禁止 `&T`/`&mut T` 借用返回与 `from` 来源证明、禁止静态/动态独占访问保护、禁止原址部分析构与手动 Allocator Lease、禁止 RAII `Drop`。
3. **无类继承与变型系统**：禁止 `class` 继承链与 `in`/`out` 协变逆变。
4. **无复杂函数重载**：避免触发指数级候选回溯（按接收者/Trait 分派，不引入基于返回类型或嵌套闭包的重载求解）。
5. **后端演进纪律**：编译器已完全自举并彻底移除 C17 后端，所有目标平台统一走零外部工具链的纯 Native 后端（PE64 / ELF64 / Mach-O 64 / WASM32 / JS ES Module / RV32IM / RV64IM / ARM Cortex-M Thumb-2，支持可执行文件、动态库与 `.a`/`.lib` 静态库），冷启动自举通过官方 Release 二进制完成，不同时维护多套内部 schema 版本。
