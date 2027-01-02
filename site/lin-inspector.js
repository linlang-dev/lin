// Shared IDE-style symbol inspector for Guide preview, Guide inline editor, and Playgrounds (with WASM-LSP enrichment).
import { apiSymbols, docUrl, icon, t, escapeHtml, highlightLin } from "./site.js";
import { getLspUri, lspDefinition, lspHover, mapVfsUriToDoc, offsetToLineCol } from "./lin-lsp-client.js";

function inlineMd(text) {
  return escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>");
}

// Grounded directly in core/prelude/prelude.lin and std/prelude/prelude.lin.
export const BUILTIN_SYMBOLS = {
  // Primitive scalar types
  I8: { k: "type", sig: "pub struct I8", zh: "8 位有符号整数（-128 .. 127，支持后缀 `i8`）。", en: "8-bit signed integer (-128 .. 127, suffix `i8`)." },
  I16: { k: "type", sig: "pub struct I16", zh: "16 位有符号整数（支持后缀 `i16`）。", en: "16-bit signed integer (suffix `i16`)." },
  I32: { k: "type", sig: "pub struct I32", zh: "32 位有符号整数（支持后缀 `i32`）。", en: "32-bit signed integer (suffix `i32`)." },
  I64: { k: "type", sig: "pub struct I64", zh: "64 位有符号整数（Lin 默认整数字面量类型）。", en: "64-bit signed integer (default integer literal type in Lin)." },
  I128: { k: "type", sig: "pub struct I128", zh: "128 位有符号整数（支持 `FromParts`/`Low`/`High` 与后缀 `i128`）。", en: "128-bit signed integer (suffix `i128`)." },
  ISize: { k: "type", sig: "pub struct ISize", zh: "指针宽度有符号整数。", en: "Pointer-sized signed integer." },
  U8: { k: "type", sig: "pub struct U8", zh: "8 位无符号整数 / 字节类型（0 .. 255，支持字节字面量 `b'a'` 与后缀 `u8`）。", en: "8-bit unsigned integer / byte (0 .. 255, byte literal `b'a'`, suffix `u8`)." },
  U16: { k: "type", sig: "pub struct U16", zh: "16 位无符号整数（支持后缀 `u16`）。", en: "16-bit unsigned integer (suffix `u16`)." },
  U32: { k: "type", sig: "pub struct U32", zh: "32 位无符号整数（支持后缀 `u32`）。", en: "32-bit unsigned integer (suffix `u32`)." },
  U64: { k: "type", sig: "pub struct U64", zh: "64 位无符号整数（支持后缀 `u64`）。", en: "64-bit unsigned integer (suffix `u64`)." },
  U128: { k: "type", sig: "pub struct U128", zh: "128 位无符号整数（支持后缀 `u128`）。", en: "128-bit unsigned integer (suffix `u128`)." },
  USize: { k: "type", sig: "pub struct USize", zh: "指针宽度无符号整数，常用于内存大小与偏移。", en: "Pointer-sized unsigned integer for memory sizes and offsets." },
  F16: { k: "type", sig: "pub struct F16", zh: "16 位 IEEE 754 半精度浮点数（支持后缀 `f16`）。", en: "16-bit IEEE 754 half-precision float (suffix `f16`)." },
  F32: { k: "type", sig: "pub struct F32", zh: "32 位 IEEE 754 单精度浮点数（支持后缀 `f32`）。", en: "32-bit IEEE 754 single-precision float (suffix `f32`)." },
  F64: { k: "type", sig: "pub struct F64", zh: "64 位 IEEE 754 双精度浮点数（默认浮点字面量类型）。", en: "64-bit IEEE 754 double-precision float (default float literal type)." },
  Bool: { k: "type", sig: "pub struct Bool", zh: "布尔值：`true` 或 `false`。", en: "Boolean type: `true` or `false`." },
  Char: { k: "type", sig: "pub struct Char", zh: "Unicode 标量字符值。", en: "Unicode scalar character value." },
  Unit: { k: "type", sig: "pub struct Unit", zh: "单元类型，表示无有意义返回值。", en: "Unit type representing no meaningful return value." },

  // Built-in text, collections, views & algebraic types
  String: { k: "struct", sig: "pub struct String", docs: "std.strings.html", zh: "UTF-8 编码不可变字符串（core.prelude 内置，更多文本操作扩展方法在 `std.strings`）。", en: "Immutable UTF-8 string (built into core.prelude; extended methods in `std.strings`)." },
  StringBuilder: { k: "struct", sig: "pub struct StringBuilder", docs: "std.strings.html", zh: "GC 托管可变字符串构建器（`New`/`Append`/`Build`）。", en: "Managed mutable string builder (`New`/`Append`/`Build`)." },
  Slice: { k: "struct", sig: "pub struct Slice[T]", zh: "零 GC 借用切片视图（指针 + 长度），实现 `ReadSeq[T]`。", en: "Zero-GC borrowed contiguous slice view (pointer + length), implementing `ReadSeq[T]`." },
  Array: { k: "struct", sig: "pub struct Array[T, N]", zh: "固定长度值语义栈数组，支持 `Zero()` / `AsSlice()`，实现 `ReadSeq[T]` 与 `MutSeq[T]`。", en: "Fixed-size value-semantics array with `Zero()` / `AsSlice()`, implementing `ReadSeq[T]` and `MutSeq[T]`." },
  List: { k: "struct", sig: "pub struct List[T]", zh: "std.prelude 内置动态连续数组，支持字面量 `[1, 2, 3]`、`Push`/`Pop`/`AsSlice`/`Seq`/`Sort`。", en: "Built-in growable array (`std.prelude`) supporting `[1, 2, 3]` literals, `Push`/`Pop`/`AsSlice`/`Seq`/`Sort`." },
  Map: { k: "struct", sig: "pub struct Map[K, V]", zh: "std.prelude 内置哈希映射表，支持字面量 `[\"k\": v]` 与 `Get`/`GetOr`/`Set`/`Has`/`Delete`。", en: "Built-in hash map (`std.prelude`) supporting `[\"k\": v]` literals and `Get`/`GetOr`/`Set`/`Has`/`Delete`." },
  Set: { k: "struct", sig: "pub struct Set[T]", zh: "std.prelude 内置哈希集合，支持 `Add`/`Has`/`Delete`/`Len`。", en: "Built-in hash set (`std.prelude`) with `Add`/`Has`/`Delete`/`Len`." },
  Seq: { k: "struct", sig: "pub struct Seq[T]", zh: "惰性序列迭代器，支持 `Filter`/`Map`/`Take`/`Skip`/`Enumerate`/`Fold`/`ToList`/`ToSet`。", en: "Lazy sequence supporting `Filter`/`Map`/`Take`/`Skip`/`Enumerate`/`Fold`/`ToList`/`ToSet`." },
  MutListView: { k: "struct", sig: "pub struct MutListView[T]", zh: "`List.SubMut(start, end)` 返回的可变子区间视图，实现 `ReadSeq[T]` 与 `MutSeq[T]`。", en: "Mutable sub-range view returned by `List.SubMut(start, end)`." },
  Option: { k: "enum", sig: "pub enum Option[T] {\n    None\n    Some(T)\n}", zh: "可选值类型（简写 `?T`），支持 `??` 默认值、`if x is .Some(v)` 与 `OkOr`。", en: "Optional value (shorthand `?T`). Unwrap with `??`, `if x is .Some(v)`, or `OkOr`." },
  Result: { k: "enum", sig: "pub enum Result[T, E] {\n    Ok(T)\n    Err(E)\n}", zh: "显式可恢复错误类型（简写 `T ! E`），配合 `try` 传播错误或 `match` 详尽处理。", en: "Explicit recoverable result type (shorthand `T ! E`); propagate with `try` or handle with `match`." },

  // Built-in concurrency types
  Channel: { k: "struct", sig: "pub struct Channel[T]", docs: "std.sync.html", zh: "M:N 协程间通信的类型安全通道，支持 `New`/`Split`/`TrySend`/`TryRecv`/`Close`。", en: "Type-safe channel for M:N tasks (`New`/`Split`/`TrySend`/`TryRecv`/`Close`)." },
  Sender: { k: "struct", sig: "pub struct Sender[T]", docs: "std.sync.html", zh: "通道的只写发送端（由 `Channel.Split()` 获得）。", en: "Write-only sending half of a `Channel[T]`." },
  Receiver: { k: "struct", sig: "pub struct Receiver[T]", docs: "std.sync.html", zh: "通道的只读接收端（由 `Channel.Split()` 获得）。", en: "Read-only receiving half of a `Channel[T]`." },
  Task: { k: "struct", sig: "pub struct Task[T]", zh: "`spawn` 返回的协程句柄，调用 `.Join()` 等待结果。", en: "Task handle returned by `spawn`; call `.Join()` to await its result." },
  Mutex: { k: "struct", sig: "pub struct Mutex[T]", docs: "std.sync.html", zh: "托管互斥锁，支持 `New`/`Get`/`Set`/`With`。", en: "Managed mutex with `New`/`Get`/`Set`/`With`." },
  TrySend: { k: "enum", sig: "pub enum TrySend {\n    Ok\n    Full\n    Closed\n}", zh: "非阻塞发送 `TrySend` 的结果枚举。", en: "Result enum of non-blocking `TrySend`." },
  TryRecv: { k: "enum", sig: "pub enum TryRecv[T] {\n    Ok(T)\n    Empty\n    Closed\n}", zh: "非阻塞接收 `TryRecv` / `RecvTimeoutMs` 的结果枚举。", en: "Result enum of `TryRecv` / `RecvTimeoutMs`." },

  // Core traits & target info
  Any: { k: "trait", sig: "pub trait Any {}", zh: "所有类型默认满足的根 trait。", en: "Root trait satisfied by every type." },
  Eq: { k: "trait", sig: "pub trait Eq {\n    fun Eq(self, other: Self) -> Bool\n}", zh: "相等比较 trait（支持 `==` / `!=`）。", en: "Equality comparison trait (`==` / `!=`)." },
  Ord: { k: "trait", sig: "pub trait Ord: Eq {\n    fun Cmp(self, other: Self) -> Ordering\n}", zh: "全序比较 trait（支持 `<` / `<=` / `>` / `>=` 与排序）。", en: "Total ordering trait (`<`, `<=`, `>`, `>=`, sorting)." },
  Ordering: { k: "enum", sig: "pub enum Ordering {\n    Less\n    Equal\n    Greater\n}", zh: "`Ord.Cmp` 返回的比较结果枚举。", en: "Comparison ordering enum returned by `Ord.Cmp`." },
  Hash: { k: "trait", sig: "pub trait Hash {\n    fun Hash(self) -> U64\n}", zh: "哈希计算 trait，用作 `Map` 键或 `Set` 元素约束。", en: "Hashing trait required for `Map` keys and `Set` elements." },
  Close: { k: "trait", sig: "pub trait Close {\n    fun Close(var self)\n}", zh: "可关闭资源 trait，常配合 `defer res.Close()` 使用。", en: "Closable resource trait, commonly paired with `defer res.Close()`." },
  ToString: { k: "trait", sig: "pub trait ToString {\n    fun ToString(self) -> String\n}", zh: "字符串化 trait，支持 `@Derive(.ToString)` 自动派生与字符串插值。", en: "String conversion trait; supports `@Derive(.ToString)` and string interpolation." },
  Iter: { k: "trait", sig: "pub trait Iter[T] {\n    fun Next(var self) -> ?T\n}", zh: "核心迭代器 trait。", en: "Core iterator trait." },
  ReadSeq: { k: "trait", sig: "pub trait ReadSeq[T] {\n    fun Len(self) -> I64\n    fun Get(self, idx: I64) -> ?T\n}", zh: "只读随机访问序列 trait（`Slice`/`Array`/`List` 均实现）。", en: "Read-only indexed sequence trait (`Slice`, `Array`, `List`)." },
  MutSeq: { k: "trait", sig: "pub trait MutSeq[T]: ReadSeq[T] {\n    fun Set(var self, idx: I64, val: T)\n    fun Swap(var self, i: I64, j: I64)\n    fun UpdateAt(var self, idx: I64, cb: (var T) -> Unit)\n}", zh: "可变随机访问序列 trait（`Array`/`List`/`MutListView` 均实现）。", en: "Mutable indexed sequence trait (`Array`, `List`, `MutListView`)." },
  BuildTarget: { k: "struct", sig: "pub struct BuildTarget {\n    // MODE, OS, ARCH, POINTER_WIDTH, IS_UNIX, IS_TEST, IS_BARE, HAS_FS, HAS_PROCESS, HAS_NET, HAS_THREADS\n    // Param(name), ParamBool(name), ParamInt(name), Feature(name)\n}", zh: "编译期目标平台常量与构建参数查询命名空间，用于 `@When(...)` 条件编译与 `-P` 参数读取。", en: "Compile-time target constants and build-parameter queries for `@When(...)` and `-P` params." },
  TargetOS: { k: "enum", sig: "pub enum TargetOS { Windows, Linux, MacOS, FreeBSD, NetBSD, Android, Ohos, Ios, IosSim, Wasi, Uefi, Custom, None }", zh: "`BuildTarget.OS` 的目标操作系统枚举。", en: "Target OS enum for `BuildTarget.OS`." },
  TargetArch: { k: "enum", sig: "pub enum TargetArch { X86_64, AArch64, Wasm32, RiscV32, RiscV64, LoongArch64, Thumbv7em, Js }", zh: "`BuildTarget.ARCH` 的目标架构枚举。", en: "Target architecture enum for `BuildTarget.ARCH`." },
  BuildMode: { k: "enum", sig: "pub enum BuildMode { Normal, Test, Bench }", zh: "`BuildTarget.MODE` 的构建模式枚举。", en: "Build mode enum for `BuildTarget.MODE`." },

  // Prelude functions & intrinsics
  Println: { k: "fun", sig: "pub fun Println(val: String)", zh: "向标准输出打印字符串并换行（std.prelude 内置）。", en: "Print a string followed by a newline to stdout (`std.prelude`)." },
  Print: { k: "fun", sig: "pub fun Print(val: String)", zh: "向标准输出打印字符串，不换行（std.prelude 内置）。", en: "Print a string to stdout without a trailing newline (`std.prelude`)." },
  Assert: { k: "fun", sig: "pub fun Assert(cond: Bool, msg: String)", zh: "断言条件为真，否则触发 `panic(msg)`（std.prelude 内置）。", en: "Assert that `cond` holds, otherwise trigger `panic(msg)` (`std.prelude`)." },
  DebugString: { k: "fun", sig: "pub fun DebugString[T](val: T) -> String", zh: "将任意值格式化为调试字符串（std.prelude 内置）。", en: "Format any value as a debug string (`std.prelude`)." },
  TypeName: { k: "fun", sig: "pub fun TypeName[T]() -> String", zh: "编译期/内建泛型类型名称查询。", en: "Intrinsic returning the name of type `T`." },
  TypeId: { k: "fun", sig: "pub fun TypeId[T]() -> U64", zh: "零 GC 唯一类型 ID 内建函数。", en: "Zero-GC intrinsic returning the unique type ID of `T`." },
  SizeOf: { k: "fun", sig: "pub fun SizeOf[T]() -> I64", zh: "返回类型 `T` 的字节大小（`@NoGc`）。", en: "Return byte size of type `T` (`@NoGc`)." },
  AlignOf: { k: "fun", sig: "pub fun AlignOf[T]() -> I64", zh: "返回类型 `T` 的内存对齐字节数（`@NoGc`）。", en: "Return alignment of type `T` in bytes (`@NoGc`)." },
  OffsetOf: { k: "fun", sig: "pub fun OffsetOf[T](field: String) -> I64", zh: "返回结构体 `T` 中指定字段的字节偏移（`@NoGc`）。", en: "Return byte offset of `field` in struct `T` (`@NoGc`)." },

  // Language keywords
  fun: { k: "keyword", sig: "fun Name(params...) -> RetType { ... }", zh: "声明函数或方法；加上 `pub` 后对模块外部可见。", en: "Declare a function or method; prefix with `pub` to export." },
  def: { k: "keyword", sig: "def TypeName { ... }\ndef TypeName: TraitName { ... }", zh: "为类型定义固有方法，或用 `def Type: Trait` 实现 trait。", en: "Define inherent methods on a type, or implement traits via `def Type: Trait`." },
  struct: { k: "keyword", sig: "struct Name {\n    pub field: Type\n}", zh: "定义值语义结构体；需要堆分配与共享引用时使用 `box`。", en: "Define a value-semantics struct; use `box` for heap allocation." },
  enum: { k: "keyword", sig: "enum Name {\n    Variant(Payload)\n}", zh: "定义代数数据类型（带负载枚举）或底层整数枚举。", en: "Define an algebraic data type (tagged union) or integer-backed enum." },
  trait: { k: "keyword", sig: "trait Name {\n    fun Method(self) -> T\n}", zh: "定义共享行为接口，支持静态泛型约束与 `dyn` 动态分发。", en: "Define a shared behavior interface for generic bounds and `dyn` dispatch." },
  match: { k: "keyword", sig: "match expr {\n    .Variant(x) => ...\n    _ => ...\n}", zh: "详尽模式匹配表达式，编译器静态检查所有分支是否覆盖。", en: "Exhaustive pattern matching expression checked at compile time." },
  box: { k: "keyword", sig: "let p: ^Node = box Node{ ... }", zh: "在 GC 堆上分配值并返回托管引用 `^T`。", en: "Allocate a value on the managed heap and return a `^T` reference." },
  defer: { k: "keyword", sig: "defer cleanup()", zh: "注册延迟语句，在离开当前作用域时按 LIFO 顺序自动执行。", en: "Schedule cleanup to run in LIFO order when leaving the current scope." },
  try: { k: "keyword", sig: "let val = try FallibleOp()", zh: "若表达式返回 `.Err(e)` 则立即向上层函数返回该错误，否则解包 `.Ok(v)`。", en: "Unwrap `.Ok(v)` or return `.Err(e)` early to the caller." },
  spawn: { k: "keyword", sig: "let task = spawn { ... }", zh: "启动轻量级 M:N 并发协程并返回 `Task[T]`。", en: "Launch a lightweight M:N concurrent task returning `Task[T]`." },
  select: { k: "keyword", sig: "select {\n    msg = ch.Recv() => ...\n}", zh: "同时等待多个通道操作，响应最先就绪的分支。", en: "Wait on multiple channel operations simultaneously." },
  unsafe: { k: "keyword", sig: "unsafe { ... } / unsafe fun ...", zh: "显式标记裸指针解引用、FFI 调用或内联汇编等底层操作。", en: "Explicitly mark raw pointer dereference, FFI, or inline assembly." },
  where: { k: "keyword", sig: "fun Sort[T](xs: List[T]) where T: Ord", zh: "为泛型类型参数添加 trait 约束条件。", en: "Attach trait bounds to generic type parameters." },
  let: { k: "keyword", sig: "let name = expr", zh: "声明不可变局部变量绑定。", en: "Declare an immutable local variable binding." },
  var: { k: "keyword", sig: "var count = 0", zh: "声明可变局部变量或可变接收者/参数（`var self`）。", en: "Declare a mutable binding or mutable receiver/parameter (`var self`)." },
  pub: { k: "keyword", sig: "pub fun / pub struct / pub field", zh: "公开可见性修饰符，导出符号供其他模块使用。", en: "Public visibility modifier exporting a declaration to other modules." },
  internal: { k: "keyword", sig: "internal fun Helper()", zh: "包内可见性修饰符，仅当前包内模块可访问。", en: "Package-internal visibility modifier." },
  const: { k: "keyword", sig: "const MAX: I64 = 100", zh: "声明编译期常量。", en: "Declare a compile-time constant." },
  is: { k: "keyword", sig: "expr is Pattern", zh: "判断值是否匹配模式。匹配成功时，可以在对应分支中使用绑定的变量。", en: "Test a value against a pattern. Bindings are available in the branch where the match succeeds." },
  as: { k: "keyword", sig: "expr as Type\nimport module as name", zh: "显式转换类型，或为导入的模块或符号指定别名。", en: "Convert a value to a type or give an imported module or symbol a local name." },
  alias: { k: "keyword", sig: "alias Name = Target", zh: "声明统一符号别名（覆盖类型、trait、函数、常量与全局变量）。", en: "Declare a unified symbol alias (types, traits, functions, constants, globals)." },
  import: { k: "keyword", sig: "import std.strings\nimport std.json { Parse }", zh: "导入模块或其指定符号。", en: "Import a module or specific symbols from a module." },
  fixed: { k: "keyword", sig: "fixed(p = obj) { ... }", zh: "在块作用域内固定托管对象地址，供裸指针 / FFI 安全访问。", en: "Pin a managed object's address within a block for raw pointer / FFI access." },
  panic: { k: "keyword", sig: "panic(\"unreachable state\")", zh: "触发不可恢复错误并展开当前协程栈（可被 `recover { ... }` 捕获）。", en: "Trigger a panic unwinding the current task (catchable via `recover { ... }`)." },
  recover: { k: "keyword", sig: "let res = recover { ... } // T ! String", zh: "捕获代码块或表达式内发生的 `panic` 并返回 `T ! String`（`Err(String)`）。", en: "Catch panics inside a block or expression, returning `T ! String`." },
  dyn: { k: "keyword", sig: "dyn TraitName", zh: "trait 对象类型，用于运行时多态动态分发。", en: "Trait object type for runtime polymorphic dispatch." },
  asm: { k: "keyword", sig: "asm(...) { ... }", zh: "在 `unsafe` 块内编写类型安全内联汇编。", en: "Write typed inline assembly inside an `unsafe` block." },

  // Built-in attributes
  "@When": { k: "attribute", sig: "@When(BuildTarget.OS == .Wasi)\n@file:When(BuildTarget.HAS_FS)", zh: "编译期条件编译注解，支持函数/类型/文件级 `@file:When(...)`。", en: "Compile-time conditional compilation attribute (also supports `@file:When(...)`)." },
  "@Suppress": { k: "attribute", sig: "@Suppress(\"WARN004\")\n@file:Suppress(\"WARN005\")", zh: "局部或文件级抑制指定编译器诊断警告代码。", en: "Locally or file-wide suppress specified compiler warning codes." },
  "@BuildParam": { k: "attribute", sig: "@BuildParam(\"APP_ENV\")\nconst ENV: String = \"dev\"", zh: "从 `-P/--param` 或 `lin.toml [params]` 注入编译期构建参数常量。", en: "Bind a compile-time constant from `-P/--param` or `lin.toml [params]`." },
  "@NoGc": { k: "attribute", sig: "@NoGc\npub fun FastPath() { ... }", zh: "静态禁止函数体内发生 GC 堆分配或隐藏 safepoint，保证零 GC 开销。", en: "Statically forbid GC heap allocation inside a function." },
  "@Bare": { k: "attribute", sig: "@Bare / @file:Bare", zh: "标记裸机/无 OS 无 GC 代码，仅允许依赖 `core.*`。", en: "Mark bare-metal zero-OS / zero-GC code restricted to `core.*`." },
  "@Inline": { k: "attribute", sig: "@Inline / @Inline(enable: false)", zh: "提示或强制控制函数内联优化。", en: "Hint or control function inlining." },
  "@Derive": { k: "attribute", sig: "@Derive(.Ord, .ToString)", zh: "为结构体或枚举自动派生 `Ord`、`ToString` 等标准 trait 实现。", en: "Automatically derive standard traits (`Ord`, `ToString`) for structs/enums." },
  "@Embed": { k: "attribute", sig: "@Embed(\"assets/template.html\")\nconst HTML: String", zh: "在编译期将外部文件内容直接嵌入为 `String` 或 `Slice[U8]` 常量。", en: "Embed a file's contents at compile time into a `String` or `Slice[U8]` constant." },
  "@Extern": { k: "attribute", sig: "@Extern(symbol: \"puts\", lib: \"c\", blocking: false)", zh: "声明外部 C/系统 FFI 符号；阻塞型系统调用需显式标注 `blocking: true`。", en: "Declare an external FFI symbol; mark blocking OS calls with `blocking: true`." },
  "@Export": { k: "attribute", sig: "@Export(\"my_c_api\")", zh: "将 Lin 函数以 C ABI 导出供外部语言或 WASM 宿主调用。", en: "Export a Lin function using C ABI for foreign or WASM host callers." },
  "@Test": { k: "attribute", sig: "@Test\nfun TestExample() { ... }", zh: "标记单元测试函数，由 `lin test` 自动发现并运行。", en: "Mark a unit test discovered and executed by `lin test`." },
  "@Bench": { k: "attribute", sig: "@Bench\nfun BenchParse() { ... }", zh: "标记性能基准测试函数，由 `lin bench` 运行。", en: "Mark a benchmark function executed by `lin bench`." },
  "@Deprecated": { k: "attribute", sig: "@Deprecated(message: \"...\", replace: \"...\", since: \"0.22.0\")", zh: "标记已弃用 API，支持迁移提示与 `errorSince` 升级为错误。", en: "Mark a deprecated API with replacement hints and optional `errorSince`." },
  "@ReprC": { k: "attribute", sig: "@ReprC\nstruct CPoint { pub x: I32; pub y: I32 }", zh: "按 C ABI 布局排列结构体字段，用于安全 FFI 互操作。", en: "Lay out struct fields using C ABI rules for FFI interop." },
  "@Packed": { k: "attribute", sig: "@Packed\nstruct Header { ... }", zh: "取消结构体字段间对齐填充字节。", en: "Eliminate padding bytes between struct fields." },
  "@Align": { k: "attribute", sig: "@Align(64)\nstruct CacheLine { ... }", zh: "指定结构体或全局变量的最小字节对齐。", en: "Specify minimum byte alignment for a struct or global variable." },
  "@TailRec": { k: "attribute", sig: "@TailRec\nfun Loop(n: I64) -> I64 { ... }", zh: "强制验证并执行尾调用优化。", en: "Enforce tail-call optimization on a recursive function." },
  "@Cold": { k: "attribute", sig: "@Cold\nfun SlowPath() { ... }", zh: "标记冷路径函数，优化分支预测与代码布局。", en: "Mark a cold path function for better branch/code layout." },
  "@NoReturn": { k: "attribute", sig: "@NoReturn\nfun Halt() { ... }", zh: "声明函数永不返回调用者。", en: "Declare that a function never returns to its caller." },
  "@Attribute": { k: "attribute", sig: "@Attribute(targets: [.Func], allowMultiple: false)", zh: "将结构体声明为自定义编译期注解类型。", en: "Declare a struct as a custom compile-time attribute type." }
};

let symbolsPromise = null;
let symbolIndex = null;
const onLoadedListeners = new Set();

export function loadSymbols(onLoaded) {
  if (onLoaded) {
    if (symbolIndex) onLoaded(symbolIndex);
    else onLoadedListeners.add(onLoaded);
  }
  if (symbolsPromise) return symbolsPromise;
  symbolsPromise = apiSymbols()
    .then(list => {
      const byFull = new Map();
      const byModTailName = new Map();
      const byName = new Map();
      const byMethodShort = new Map();
      const byModTail = new Map();

      for (const e of list) {
        if (!e || !e.n) continue;
        const mod = e.m || "";
        const tail = mod.includes(".") ? mod.slice(mod.lastIndexOf(".") + 1) : mod;
        if (e.k === "mod") {
          byFull.set(mod, e);
          if (!byModTail.has(tail)) byModTail.set(tail, e);
          continue;
        }
        byFull.set(`${mod}.${e.n}`, e);
        const keyTail = `${tail}.${e.n}`;
        if (!byModTailName.has(keyTail)) byModTailName.set(keyTail, []);
        byModTailName.get(keyTail).push(e);

        if (!byName.has(e.n)) byName.set(e.n, []);
        byName.get(e.n).push(e);

        if (e.k === "method" && e.n.includes(".")) {
          const shortName = e.n.slice(e.n.lastIndexOf(".") + 1);
          if (!byMethodShort.has(shortName)) byMethodShort.set(shortName, []);
          byMethodShort.get(shortName).push(e);
        }
      }
      symbolIndex = { byFull, byModTailName, byName, byMethodShort, byModTail };
      for (const cb of onLoadedListeners) cb(symbolIndex);
      onLoadedListeners.clear();
      return symbolIndex;
    })
    .catch(() => {
      symbolIndex = {
        byFull: new Map(),
        byModTailName: new Map(),
        byName: new Map(),
        byMethodShort: new Map(),
        byModTail: new Map()
      };
      return symbolIndex;
    });
  return symbolsPromise;
}

export function analyzeSnippet(src) {
  const lines = src.split("\n");
  const decls = new Map();
  const varTypes = new Map();
  const imports = new Map();
  const importedMods = new Set();
  const importedSymbols = new Map();
  let currentDefOwner = "";
  let defDepth = 0;

  function collectBlock(startIdx, maxLines = 12) {
    const out = [lines[startIdx]];
    let depth = 0;
    let sawOpen = false;
    for (let i = startIdx; i < lines.length && i < startIdx + maxLines; i += 1) {
      const ln = lines[i];
      if (i > startIdx) out.push(ln);
      for (const ch of ln) {
        if (ch === "{") { depth += 1; sawOpen = true; }
        else if (ch === "}") depth -= 1;
      }
      if (sawOpen && depth <= 0) break;
    }
    return out.join("\n").trimEnd();
  }

  function docAbove(idx) {
    const docs = [];
    for (let i = idx - 1; i >= 0; i -= 1) {
      const tr = lines[i].trim();
      if (tr.startsWith("///")) docs.unshift(tr.slice(3).trim());
      else if (tr.startsWith("@")) continue;
      else break;
    }
    return docs.join(" ");
  }

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const tr = raw.trim();
    if (!tr || tr.startsWith("//")) continue;

    if (currentDefOwner) {
      for (const ch of raw) {
        if (ch === "{") defDepth += 1;
        else if (ch === "}") defDepth -= 1;
      }
      if (defDepth <= 0) {
        currentDefOwner = "";
        defDepth = 0;
      }
    }

    const impMatch = tr.match(/^import\s+([A-Za-z_][\w.]*)(?:\s+as\s+([A-Za-z_]\w*))?(?:\s*\{\s*([^}]+)\s*\})?/);
    if (impMatch) {
      const fullMod = impMatch[1];
      const alias = impMatch[2] || (fullMod.includes(".") ? fullMod.slice(fullMod.lastIndexOf(".") + 1) : fullMod);
      imports.set(alias, fullMod);
      importedMods.add(fullMod);
      if (impMatch[3]) {
        for (const item of impMatch[3].split(/[,;]/)) {
          const nm = item.trim().split(/\s+as\s+/)[0]?.trim();
          if (nm) importedSymbols.set(nm, fullMod);
        }
      }
      continue;
    }

    const defMatch = tr.match(/^def(?:\[[^\]]+\])?\s+([A-Za-z_]\w*)/);
    if (defMatch) {
      currentDefOwner = defMatch[1];
      defDepth = 0;
      for (const ch of raw) {
        if (ch === "{") defDepth += 1;
        else if (ch === "}") defDepth -= 1;
      }
      continue;
    }

    const typeMatch = tr.match(/^(?:pub\s+|internal\s+)?(struct|enum|trait|alias)\s+([A-Za-z_]\w*)/);
    if (typeMatch) {
      const [, kind, name] = typeMatch;
      const sig = kind === "alias" ? tr : collectBlock(i, 12);
      if (!decls.has(name)) {
        decls.set(name, { local: true, kind, name, line: i + 1, sig, doc: docAbove(i) });
      }
      continue;
    }

    const fnMatch = tr.match(/^(?:pub\s+|internal\s+)?(?:unsafe\s+)?fun\s+([A-Za-z_]\w*)\s*(\[[^\]]+\])?\s*\(([^)]*)\)(?:\s*->\s*([^\{]+))?/);
    if (fnMatch) {
      const name = fnMatch[1];
      const sigLine = tr.replace(/\s*\{.*$/, "").trim();
      const entry = {
        local: true,
        kind: currentDefOwner ? "method" : "fun",
        owner: currentDefOwner,
        name: currentDefOwner ? `${currentDefOwner}.${name}` : name,
        shortName: name,
        line: i + 1,
        sig: sigLine,
        doc: docAbove(i)
      };
      if (currentDefOwner) decls.set(`${currentDefOwner}.${name}`, entry);
      if (!decls.has(name)) decls.set(name, entry);
      continue;
    }

    const constMatch = tr.match(/^(?:pub\s+|internal\s+)?const\s+([A-Za-z_]\w*)/);
    if (constMatch && !decls.has(constMatch[1])) {
      decls.set(constMatch[1], {
        local: true,
        kind: "const",
        name: constMatch[1],
        line: i + 1,
        sig: tr,
        doc: docAbove(i)
      });
      continue;
    }

    const bindMatch = tr.match(/^(let|var)\s+([A-Za-z_]\w*)(?:\s*:\s*\??\^?([A-Za-z_]\w*))?(?:\s*=\s*(.+))?/);
    if (bindMatch) {
      const [, kw, varName, explicitType, rhsRaw] = bindMatch;
      if (!decls.has(varName)) {
        decls.set(varName, {
          local: true,
          kind: kw,
          name: varName,
          line: i + 1,
          sig: tr,
          doc: ""
        });
      }
      if (explicitType) {
        varTypes.set(varName, explicitType);
      } else if (rhsRaw) {
        const rhs = rhsRaw.trim();
        let inferred = "";
        if (rhs.startsWith('"') || rhs.startsWith('#"')) inferred = "String";
        else if (/^\[\s*:|\[\s*"[^"]*"\s*:/.test(rhs)) inferred = "Map";
        else if (rhs.startsWith("[")) inferred = "List";
        else {
          const ctor = rhs.match(/^(?:box\s+)?([A-Z]\w*)(?:\[[^\]]+\])?(?:\{|\.[A-Z]\w*\s*\()/);
          if (ctor) inferred = ctor[1];
        }
        if (inferred) varTypes.set(varName, inferred);
      }
    }
  }
  return { decls, varTypes, imports, importedMods, importedSymbols };
}

export function renderLinesHtml(src) {
  const highlighted = highlightLin(src);
  const rawLines = highlighted.split("\n");
  const openStack = [];
  return rawLines.map((lineHtml, idx) => {
    const prefix = openStack.join("");
    const tagRe = /<\/?span\b[^>]*>/g;
    for (const m of lineHtml.matchAll(tagRe)) {
      if (m[0].startsWith("</")) openStack.pop();
      else openStack.push(m[0]);
    }
    const suffix = "</span>".repeat(openStack.length);
    return `<span class="code-line" data-line="${idx + 1}">${prefix}${lineHtml}${suffix}</span>`;
  }).join("\n");
}

export function wrapBareIdentifiers(rootEl) {
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let node;
  while ((node = walker.nextNode())) {
    const p = node.parentElement;
    if (!p || p.classList.contains("tok-comment") || p.classList.contains("tok-string") ||
        p.classList.contains("tok-number") || p.classList.contains("tok-attribute") ||
        p.classList.contains("tok-keyword") || p.classList.contains("tok-type") ||
        p.classList.contains("tok-function") || p.classList.contains("tok-ident")) {
      continue;
    }
    if (/[A-Za-z_]/.test(node.nodeValue)) textNodes.push(node);
  }
  for (const tn of textNodes) {
    const text = tn.nodeValue;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(/[A-Za-z_]\w*/g)) {
      if (m.index > last) frag.append(text.slice(last, m.index));
      const span = document.createElement("span");
      span.className = "tok-ident";
      span.textContent = m[0];
      frag.append(span);
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.append(text.slice(last));
    tn.replaceWith(frag);
  }
}

export function getTokenContext(span) {
  const name = span.textContent.trim();
  const isCall = span.classList.contains("tok-function");
  const isTypeLike = span.classList.contains("tok-type");
  const lineEl = span.closest(".code-line");
  let prevIdent = "";
  let hasLeadingDot = false;

  // Walk immediate preceding sibling text/element (stops at newline or line boundary).
  let cur = span.previousSibling;
  while (cur && cur.nodeType === Node.TEXT_NODE && /^[ \t]*$/.test(cur.nodeValue)) cur = cur.previousSibling;
  if (cur && cur.nodeType === Node.TEXT_NODE) {
    const seg = cur.nodeValue.includes("\n") ? cur.nodeValue.slice(cur.nodeValue.lastIndexOf("\n") + 1) : cur.nodeValue;
    if (/\.[ \t]*$/.test(seg)) {
      hasLeadingDot = true;
      const beforeDot = seg.replace(/\.[ \t]*$/, "");
      if (beforeDot.trim()) {
        const m = beforeDot.match(/([A-Za-z_]\w*)[ \t]*$/);
        if (m) prevIdent = m[1];
      } else if (!cur.nodeValue.includes("\n")) {
        let prev = cur.previousSibling;
        while (prev && prev.nodeType === Node.TEXT_NODE && /^[ \t]*$/.test(prev.nodeValue)) prev = prev.previousSibling;
        if (prev && prev.nodeType === Node.ELEMENT_NODE) {
          prevIdent = prev.textContent.trim();
        }
      }
    }
  }
  return { name, isCall, isTypeLike, prevIdent, hasLeadingDot, lineNo: Number(lineEl?.dataset.line || 0) };
}

function isTypeKind(k) {
  return k === "struct" || k === "enum" || k === "trait" || k === "type";
}

function matchesTokenKind(entry, isCall, isTypeLike) {
  if (isCall) return entry.k === "fun" || entry.k === "method";
  if (isTypeLike) return isTypeKind(entry.k) || entry.k === "const";
  return true;
}

export function resolveSymbol(ctx, analysis) {
  const { name, isCall, isTypeLike, prevIdent, hasLeadingDot } = ctx;
  if (!name || name === "_") return null;

  if (name.startsWith("@")) {
    const normalized = name.startsWith("@file:") ? "@" + name.slice(6) : name;
    const hint = Object.prototype.hasOwnProperty.call(BUILTIN_SYMBOLS, normalized)
      ? BUILTIN_SYMBOLS[normalized]
      : null;
    const bareAttr = normalized.slice(1);
    if (symbolIndex) {
      const hits = symbolIndex.byName.get(bareAttr);
      if (hits?.length) {
        const preferred = hits.find(e => analysis.importedMods.has(e.m))
          || hits.find(e => e.m === "core.prelude" || e.m === "std.prelude")
          || hits[0];
        return { source: "api", entry: preferred, builtinHint: hint, displayName: name };
      }
    }
    if (hint) return { source: "builtin", name, entry: hint };
    return null;
  }

  if (prevIdent && analysis.imports.has(prevIdent) && symbolIndex) {
    const fullMod = analysis.imports.get(prevIdent);
    const exact = symbolIndex.byFull.get(`${fullMod}.${name}`);
    if (exact) return { source: "api", entry: exact };
  }

  const ownerType = prevIdent ? (analysis.varTypes.get(prevIdent) || prevIdent) : "";
  if (ownerType && analysis.decls.has(`${ownerType}.${name}`)) {
    return { source: "local", entry: analysis.decls.get(`${ownerType}.${name}`) };
  }

  if (ownerType && symbolIndex) {
    const ownerMethod = symbolIndex.byName.get(`${ownerType}.${name}`);
    if (ownerMethod?.length) {
      const preferred = ownerMethod.find(e => analysis.importedMods.has(e.m))
        || ownerMethod.find(e => e.m === "std.prelude" || e.m === "core.prelude")
        || ownerMethod[0];
      return { source: "api", entry: preferred, alts: ownerMethod.filter(m => m !== preferred).slice(0, 3) };
    }
  }

  if (!hasLeadingDot && analysis.decls.has(name)) {
    return { source: "local", entry: analysis.decls.get(name) };
  }

  if (analysis.imports.has(name) && symbolIndex) {
    const fullMod = analysis.imports.get(name);
    const modEntry = symbolIndex.byFull.get(fullMod);
    if (modEntry) return { source: "api", entry: modEntry };
  }

  if (analysis.importedSymbols.has(name) && symbolIndex) {
    const fullMod = analysis.importedSymbols.get(name);
    const exact = symbolIndex.byFull.get(`${fullMod}.${name}`);
    if (exact) return { source: "api", entry: exact };
  }

  if (hasLeadingDot && symbolIndex) {
    const methods = symbolIndex.byMethodShort.get(name);
    if (methods?.length) {
      const preferred = (ownerType && methods.find(e => e.n === `${ownerType}.${name}` || e.n.startsWith(`${ownerType}[`)))
        || methods.find(e => analysis.importedMods.has(e.m))
        || methods.find(e => e.m === "std.prelude" || e.m === "core.prelude")
        || methods.find(e => e.m === "std.strings" || e.m.startsWith("core."))
        || methods[0];
      return { source: "api", entry: preferred, alts: methods.filter(m => m !== preferred).slice(0, 3) };
    }
  }

  const builtinHint = (!hasLeadingDot && Object.prototype.hasOwnProperty.call(BUILTIN_SYMBOLS, name))
    ? BUILTIN_SYMBOLS[name]
    : null;
  if (symbolIndex) {
    const rawHits = symbolIndex.byName.get(name);
    if (rawHits?.length) {
      const hits = rawHits.filter(e => matchesTokenKind(e, isCall, isTypeLike));
      if (hits.length) {
        const fromImport = hits.find(e => analysis.importedMods.has(e.m));
        if (fromImport) return { source: "api", entry: fromImport, builtinHint, alts: hits.filter(h => h !== fromImport).slice(0, 3) };
        const fromPrelude = hits.find(e => e.m === "core.prelude" || e.m === "std.prelude");
        if (fromPrelude) return { source: "api", entry: fromPrelude, builtinHint, alts: hits.filter(h => h !== fromPrelude && analysis.importedMods.has(h.m)).slice(0, 3) };
        if (!isCall) {
          const typeHits = hits.filter(e => isTypeKind(e.k));
          if (typeHits.length === 1) return { source: "api", entry: typeHits[0], builtinHint };
          const coreType = typeHits.find(e => e.m.startsWith("core."));
          if (coreType) return { source: "api", entry: coreType, builtinHint, alts: typeHits.filter(h => h !== coreType).slice(0, 3) };
        }
      }
    }
    const modByTail = symbolIndex.byModTail.get(name);
    if (modByTail && !hasLeadingDot && !isCall && !isTypeLike) {
      return { source: "api", entry: modByTail };
    }
  }

  if (builtinHint) return { source: "builtin", name, entry: builtinHint };
  return null;
}

export function annotateTokens(rootEl, analysis) {
  for (const span of rootEl.querySelectorAll(".tok-type, .tok-function, .tok-keyword, .tok-attribute, .tok-ident")) {
    const ctx = getTokenContext(span);
    const resolved = resolveSymbol(ctx, analysis);
    span.classList.toggle("sym-tok", Boolean(resolved));
  }
}

// Shared floating IDE-style symbol popover singleton.
let popoverEl = null;
let activeTokenEl = null;

function ensurePopover() {
  if (popoverEl) return popoverEl;
  popoverEl = document.createElement("div");
  popoverEl.className = "sym-popover";
  popoverEl.setAttribute("role", "dialog");
  popoverEl.setAttribute("aria-label", "Symbol definition");
  popoverEl.hidden = true;
  document.body.append(popoverEl);

  document.addEventListener("click", event => {
    if (!popoverEl || popoverEl.hidden) return;
    if (popoverEl.contains(event.target) || event.target.closest(".sym-tok")) return;
    closeSymbolPopover();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && popoverEl && !popoverEl.hidden) {
      closeSymbolPopover();
    }
  });
  window.addEventListener("resize", () => {
    if (popoverEl && !popoverEl.hidden && activeTokenEl) {
      positionPopover(activeTokenEl.getBoundingClientRect());
    }
  });
  return popoverEl;
}

export function closeSymbolPopover() {
  if (popoverEl) popoverEl.hidden = true;
  activeTokenEl?.classList.remove("is-active");
  activeTokenEl = null;
}

export function isPopoverOpenFor(span) {
  return Boolean(popoverEl && !popoverEl.hidden && activeTokenEl === span);
}

function positionPopover(anchorRect) {
  const pop = ensurePopover();
  pop.style.left = "0px";
  pop.style.top = "0px";
  pop.hidden = false;
  const popRect = pop.getBoundingClientRect();
  const pad = 12;
  let left = anchorRect.left + window.scrollX;
  const maxLeft = window.scrollX + window.innerWidth - popRect.width - pad;
  left = Math.max(window.scrollX + pad, Math.min(left, maxLeft));

  let top = anchorRect.bottom + window.scrollY + 8;
  const spaceBelow = window.innerHeight - anchorRect.bottom;
  if (spaceBelow < popRect.height + 16 && anchorRect.top > popRect.height + 16) {
    top = anchorRect.top + window.scrollY - popRect.height - 8;
  }
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

export function openSymbolPopover(span, resolved, { onJumpLine, newTabLinks = false } = {}) {
  const pop = ensurePopover();
  activeTokenEl?.classList.remove("is-active");
  activeTokenEl = span;
  span.classList.add("is-active");

  const linkTarget = newTabLinks ? ' target="_blank" rel="noopener"' : "";
  let badge = "";
  let title = "";
  let meta = "";
  let sig = "";
  let docHtml = "";
  let actionsHtml = "";

  if (resolved.source === "local") {
    const e = resolved.entry;
    badge = e.kind;
    title = e.name;
    meta = t(`本示例 · 第 ${e.line} 行`, `Local · line ${e.line}`);
    sig = e.sig;
    docHtml = inlineMd(e.doc || t("定义在当前代码中。", "Defined in this code."));
    if (onJumpLine) {
      actionsHtml = `<button type="button" class="sym-pop-btn" data-jump-line="${e.line}">${icon("code")}${t(`定位到第 ${e.line} 行`, `Jump to line ${e.line}`)}</button>`;
    }
  } else if (resolved.source === "api") {
    const e = resolved.entry;
    const hint = resolved.builtinHint;
    const isPrelude = e.m === "core.prelude" || e.m === "std.prelude";
    badge = hint?.k === "attribute" ? "attribute" : e.k;
    title = resolved.displayName || (e.k === "mod" ? e.n : isPrelude ? e.n : `${e.m}::${e.n}`);
    meta = isPrelude ? e.m : (e.k === "mod" ? t("标准库模块", "Module") : e.m);
    sig = e.s || hint?.sig || (e.k === "mod" ? `import ${e.n}` : e.n);
    const rawDoc = e.d || (hint ? t(hint.zh, hint.en) : "");
    const apiHref = docUrl(e.h);
    actionsHtml = `<a class="sym-pop-btn sym-pop-primary" href="${escapeHtml(apiHref)}"${linkTarget}>${icon("external")}${t("API 文档", "API Docs")}</a>`;
    if (e.src) {
      actionsHtml += `<a class="sym-pop-btn" href="${escapeHtml(docUrl(e.src))}"${linkTarget}>${icon("code")}${t("查看源码声明", "View Source")}</a>`;
    }
    if (resolved.alts?.length) {
      const altLinks = resolved.alts.map(a =>
        `<a href="${escapeHtml(docUrl(a.h))}"${linkTarget}>${escapeHtml(`${a.m}::${a.n}`)}</a>`
      ).join(" · ");
      docHtml = rawDoc
        ? `${inlineMd(rawDoc)}<div class="sym-pop-alts">${t("其他同名：", "Also in: ")}${altLinks}</div>`
        : `<div class="sym-pop-alts">${t("其他同名：", "Also in: ")}${altLinks}</div>`;
    } else {
      docHtml = rawDoc ? inlineMd(rawDoc) : "";
    }
  } else if (resolved.source === "builtin") {
    const e = resolved.entry;
    badge = e.k;
    title = resolved.name;
    meta = e.k === "keyword"
      ? t("语言关键字", "Keyword")
      : e.k === "attribute"
        ? t("编译期注解", "Attribute")
        : t("Prelude 内置", "Prelude");
    sig = e.sig;
    docHtml = inlineMd(t(e.zh, e.en));
    if (e.docs) {
      actionsHtml = `<a class="sym-pop-btn sym-pop-primary" href="${escapeHtml(docUrl(e.docs))}"${linkTarget}>${icon("external")}${t("API 文档", "API Docs")}</a>`;
    }
  } else if (resolved.source === "lsp") {
    badge = resolved.badge || "sym";
    title = resolved.title || "";
    meta = resolved.meta || "LSP";
    sig = resolved.sig || "";
    docHtml = resolved.doc ? inlineMd(resolved.doc) : "";
    const parts = [];
    if (resolved.localLine && onJumpLine) {
      parts.push(`<button type="button" class="sym-pop-btn" data-jump-line="${resolved.localLine}">${icon("code")}${t(`定位到第 ${resolved.localLine} 行`, `Jump to line ${resolved.localLine}`)}</button>`);
    }
    if (resolved.docHref) {
      parts.push(`<a class="sym-pop-btn sym-pop-primary" href="${escapeHtml(resolved.docHref)}"${linkTarget}>${icon("external")}${t("API 文档", "API Docs")}</a>`);
    }
    if (resolved.srcHref) {
      parts.push(`<a class="sym-pop-btn" href="${escapeHtml(resolved.srcHref)}"${linkTarget}>${icon("code")}${t("查看源码声明", "View Source")}</a>`);
    }
    actionsHtml = parts.join("");
  }

  pop.innerHTML = `
    <div class="sym-pop-head">
      <span class="sym-pop-kind sym-k-${escapeHtml(badge)}">${escapeHtml(badge)}</span>
      <strong class="sym-pop-title">${escapeHtml(title)}</strong>
      <span class="sym-pop-meta">${escapeHtml(meta)}</span>
      <button type="button" class="sym-pop-close" aria-label="${t("关闭", "Close")}">${icon("close")}</button>
    </div>
    ${sig ? `<pre class="sym-pop-sig"><code>${highlightLin(sig)}</code></pre>` : ""}
    ${docHtml ? `<div class="sym-pop-doc">${docHtml}</div>` : ""}
    ${actionsHtml ? `<div class="sym-pop-actions">${actionsHtml}</div>` : ""}
  `;

  pop.querySelector(".sym-pop-close")?.addEventListener("click", closeSymbolPopover);
  const jumpBtn = pop.querySelector("[data-jump-line]");
  if (jumpBtn && onJumpLine) {
    jumpBtn.addEventListener("click", () => {
      const ln = Number(jumpBtn.dataset.jumpLine);
      closeSymbolPopover();
      onJumpLine(ln);
    });
  }
  positionPopover(span.getBoundingClientRect());
}

// Ctrl+Hover & Ctrl+Click inspection inside overlaid textarea+highlight editors (Playground & Guide edit mode).
const ctrlEditors = new Set();
let ctrlListenersBound = false;
let ctrlHeld = false;

function prepareHighlightForInspect(entry) {
  const { ta, hl } = entry;
  const hasAnnotated = Boolean(hl.querySelector(".sym-tok"));
  if (hasAnnotated && entry.readySrc === ta.value && entry.readyWithSymbols === Boolean(symbolIndex)) return;
  entry.analysis = analyzeSnippet(ta.value);
  wrapBareIdentifiers(hl);
  annotateTokens(hl, entry.analysis);
  entry.readySrc = ta.value;
  entry.readyWithSymbols = Boolean(symbolIndex);
}

function setCtrlMode(active) {
  ctrlHeld = active;
  for (const entry of ctrlEditors) {
    const wrap = entry.ta.parentElement;
    if (!wrap) continue;
    const visible = entry.ta.offsetWidth > 0 && entry.ta.offsetHeight > 0;
    if (active && visible) {
      prepareHighlightForInspect(entry);
      wrap.classList.add("is-ctrl-inspect");
    } else {
      wrap.classList.remove("is-ctrl-inspect");
    }
  }
}

function bindGlobalCtrlListeners() {
  if (ctrlListenersBound) return;
  ctrlListenersBound = true;
  window.addEventListener("keydown", event => {
    if ((event.key === "Control" || event.key === "Meta") && !event.repeat) {
      setCtrlMode(true);
    }
  });
  window.addEventListener("keyup", event => {
    if (event.key === "Control" || event.key === "Meta") {
      setCtrlMode(false);
    }
  });
  window.addEventListener("blur", () => {
    if (ctrlHeld) setCtrlMode(false);
  });
}

function jumpTextareaToLine(ta, lineNo, symbolName) {
  const lines = ta.value.split("\n");
  const idx = Math.max(0, Math.min(lineNo - 1, lines.length - 1));
  let offset = 0;
  for (let i = 0; i < idx; i += 1) offset += lines[i].length + 1;
  const lineText = lines[idx] || "";
  const symIdx = symbolName ? lineText.indexOf(symbolName) : -1;
  const start = symIdx >= 0 ? offset + symIdx : offset;
  const end = symIdx >= 0 ? start + symbolName.length : offset + lineText.length;

  ta.focus();
  ta.setSelectionRange(start, end);
  const lineH = parseFloat(getComputedStyle(ta).lineHeight) || 24;
  ta.scrollTop = Math.max(0, idx * lineH - ta.clientHeight * 0.35);
  ta.dispatchEvent(new Event("scroll"));
}

const ctrlAttached = new WeakSet();

function parseLspHoverMarkdown(md) {
  if (!md) return null;
  const m = md.match(/^```lin\s*\n([\s\S]*?)\n```(?:\s*\n\n([\s\S]*))?$/);
  if (m) return { sig: m[1].trim(), doc: (m[2] || "").trim() };
  return { sig: "", doc: md.trim() };
}

function tokenOffsetInHighlight(highlightEl, targetTok) {
  const walker = document.createTreeWalker(highlightEl, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let node = walker.nextNode();
  while (node) {
    if (targetTok.contains(node)) return offset;
    offset += node.nodeValue.length;
    node = walker.nextNode();
  }
  return -1;
}

export function attachCtrlInspect(textarea, highlightEl) {
  if (!textarea || !highlightEl || ctrlAttached.has(textarea)) return;
  ctrlAttached.add(textarea);
  loadSymbols();
  bindGlobalCtrlListeners();
  const lspUri = getLspUri(textarea);

  const entry = { ta: textarea, hl: highlightEl, analysis: null, readySrc: null, readyWithSymbols: false };
  ctrlEditors.add(entry);

  textarea.addEventListener("input", () => {
    entry.readySrc = null;
    closeSymbolPopover();
  });

  highlightEl.addEventListener("mousedown", event => {
    if (!(event.ctrlKey || event.metaKey)) return;
    const tok = event.target.closest(".sym-tok");
    if (!tok) return;
    event.preventDefault();
    event.stopPropagation();
    prepareHighlightForInspect(entry);
    const tokOffset = tokenOffsetInHighlight(highlightEl, tok);
    const ctx = getTokenContext(tok);
    const resolved = resolveSymbol(ctx, entry.analysis);
    const onJumpLine = ln => {
      const localName = resolved?.entry?.shortName || resolved?.entry?.name || ctx.name || "";
      setCtrlMode(false);
      jumpTextareaToLine(textarea, ln, localName);
    };
    if (resolved) {
      openSymbolPopover(tok, resolved, { newTabLinks: true, onJumpLine });
    }
    if (tokOffset >= 0) {
      const text = textarea.value;
      const { line, character } = offsetToLineCol(text, tokOffset);
      Promise.all([
        lspHover(lspUri, text, line, character),
        lspDefinition(lspUri, text, line, character)
      ]).then(([md, loc]) => {
        if (!md && !loc) return;
        if (textarea.value !== text) return;
        if (resolved && activeTokenEl !== tok) return;
        const parsed = parseLspHoverMarkdown(md);
        const sig = parsed?.sig || "";
        const doc = parsed?.doc || "";
        let meta = "LSP";
        let localLine = 0;
        let docHref = "";
        let srcHref = "";
        if (loc) {
          if (loc.uri === lspUri) {
            localLine = loc.line + 1;
            meta = t(`本文件 · 第 ${localLine} 行`, `Local · line ${localLine}`);
          } else {
            const mapped = mapVfsUriToDoc(loc.uri, loc.line);
            if (mapped) {
              meta = mapped.mod;
              docHref = mapped.docHref;
              srcHref = mapped.srcHref;
            }
          }
        }
        const badge = /^struct\b/.test(sig) ? "struct"
          : /^enum\b/.test(sig) ? "enum"
          : /^trait\b/.test(sig) ? "trait"
          : /^fun\b|^pub fun\b/.test(sig) ? "fun"
          : resolved?.entry?.k || resolved?.entry?.kind || "sym";
        openSymbolPopover(tok, {
          source: "lsp",
          badge,
          title: ctx.name || "",
          meta,
          sig,
          doc,
          localLine,
          docHref,
          srcHref
        }, { newTabLinks: true, onJumpLine });
      });
    }
  });
}
