import { chapter, topic, p, table, example, related } from "./topic.js";

export const source = topic("source", "文件、标识符与注释", "Files, identifiers and comments",
  p("源码是 UTF-8 编码的 `.lin` 文件，名称区分大小写。变量可以叫 `total` 或 `总计`。`_` 单独出现表示丢弃结果或忽略一个模式，不能用 `let _ = expr` 保存值。",
    "Source files use UTF-8 and the `.lin` extension. Names are case-sensitive. Both `total` and `总计` are identifiers. A lone `_` discards a result or ignores a pattern. Write `_ = expr` to discard a value."),
  p("文件顶部的 `//!` 介绍模块，声明前的 `///` 描述公开接口，两者会进入 `lin doc`。普通行注释用 `//`，块注释用 `/* ... */`。",
    "Use `//!` at the top for module documentation and `///` above a declaration for its public contract. Both feed `lin doc`. Ordinary comments use `//` or `/* ... */`."),
  p("`is` 和 `as` 是硬关键字。前者匹配模式，后者用于类型转换和导入别名。字段名与关键字相同时，用反引号包裹。`self`、`Self` 和 `_` 不能转义。`alias` 和 `where` 只在特定位置有特殊含义，可以用作普通变量名。",
    "`is` and `as` are hard keywords. Use `is` to test a pattern and `as` to cast a value or rename an import. Escape a field that shares a keyword’s name with backticks. `self`, `Self` and `_` cannot be escaped. Contextual words such as `alias` and `where` can be variable names."),
  example("lin", "greeting.lin", `//! Greeting helpers.

/// Return a short greeting.
pub fun Greet(name: String) -> String {
    "Hello, \${name}"
}

pub fun Main() -> I64 {
    Println(Greet("Lin"))
    0
}`),
  related(null, "2-4")
);

export const numbers = topic("numbers", "字面量、位运算与运算顺序", "Literals, bit operations and precedence",
  p("整数可写成十进制、`0b` 二进制、`0o` 八进制或 `0x` 十六进制。下划线便于分组。`U8` 只能保存 0 到 255，拼接高低字节时先扩宽，再左移。",
    "Use decimal, `0b` binary, `0o` octal or `0x` hexadecimal literals. Underscores group digits. A `U8` holds only 0 through 255, so widen the high byte before shifting it."),
  example("lin", "bits.lin", `pub fun Main() -> I64 {
    let high: U8 = 0x01
    let low: U8 = 0b0000_0101
    let port = ((high as U16) << 8) | (low as U16)
    Println("\${port}") // 261
    0
}`),
  p("`&`、`|`、`^` 和 `~` 分别表示按位与、或、异或、取反。布尔条件用短路运算符 `&&` 和 `||`。乘除先于加减，加减先于移位。混合类型转换、位运算和比较时，用括号写明顺序。",
    "`&`, `|`, `^` and `~` are bitwise AND, OR, XOR and complement. Use short-circuit `&&` and `||` for booleans. Multiplication binds tighter than addition, and addition tighter than shifts. Parenthesize casts and bit operations inside comparisons."),
  p("没有上下文的整数字面量默认推导为 `I64`。让目标类型约束字面量，或写后缀，例如 `42u32`。运行时的整数加减乘按位宽回绕。做容量计算时，先检查范围再运算。",
    "An unconstrained integer literal defaults to `I64`. Give it an expected type or use a suffix such as `42u32`. Integer addition, subtraction and multiplication wrap at the type width. Check bounds before doing capacity arithmetic."),
  related("scalars", "7-1")
);

export const text = topic("text", "字符串、字节与插值", "Strings, bytes and interpolation",
  p("`String` 是不可变的字节视图。`Len()` 和切片使用字节位置，`Chars()` 按 Unicode 标量迭代。`'林'` 是一个 `Char`，`b'A'` 是一个 `U8`。截取用户输入时应先找到字符边界。",
    "A `String` is an immutable byte view. `Len()` and slicing use byte offsets. `Chars()` iterates Unicode scalars. `'林'` is a `Char` and `b'A'` is a `U8`. Locate character boundaries before slicing user input."),
  example("lin", "text.lin", `pub fun Main() -> I64 {
    let word = "A林"
    Println("\${word.Len()} bytes")
    for ch in word.Chars() { Println("\${ch}") }
    let template = #"literal: \${word}, value: $#{word}"#
    Println(template)
    0
}`),
  p("普通字符串使用 `\${expr}` 插值。原始字符串两端各有几个 `#`，插值的 `$` 后就跟几个 `#`。多行文本用三个双引号围起，编译器去掉公共缩进。字节串 `b\"LIN\"` 默认是只读 `Slice[U8]`，也可通过目标类型得到定长数组。",
    "Use `\${expr}` for interpolation. In a raw string the number of `#` characters after `$` must match its delimiters. Triple quotes introduce multiline strings with common indentation removed. The byte literal `b\"LIN\"` defaults to a read-only `Slice[U8]` or adopts an expected array type."),
  related("std-json", "2-7-3")
);

export const views = topic("views", "选择容器，区分切片和副本", "Choose a collection and understand views",
  table([["目标", "Goal"], ["选择", "Use"], ["行为", "Behavior"]],
    [["固定长度", "Fixed length"], "`Array[T, N]`", ["值拷贝，长度属于类型。", "Copied by value. Length is part of the type."]],
    [["追加或删除", "Grow or shrink"], "`List[T]`", ["赋值共享同一个容器，`Push` 可能改变存储位置。", "Assignments share the container. `Push` can move storage."]],
    [["读一段连续数据", "Read a range"], "`Slice[T]`", ["`[a..b]` 含 a 不含 b。`ToList()` 复制元素。", "`[a..b]` excludes b. `ToList()` copies the elements."]],
    [["按键访问", "Lookup by key"], "`Map[K, V]`", ["`Get` 保留缺失信息，`GetOr` 提供默认值。", "`Get` preserves absence. `GetOr` supplies a default."]],
    [["去重和成员测试", "Deduplication"], "`Set[T]`", ["用 `Add` 和 `Has`，需要稳定顺序时另行排序。", "Use `Add` and `Has`. Sort separately for a stable order."]]),
  p("让只读函数接收切片，调用者可以传列表或数组的 `AsSlice()`。视图与源共享元素，不能把指向栈上局部数组的切片返回给调用者。需要独立保存一段数据时复制元素，列表扩容后重新取视图。",
    "A reader taking a slice can accept `AsSlice()` from a list or array. Views share elements. A slice into a local stack array cannot escape through a return. Copy elements for independent storage and take a new view after a list grows."),
  related("lists-slices", "4-6")
);

export const loops = topic("loops", "循环、标签与尾表达式", "Loops, labels and tail expressions",
  p("`for` 同时支持条件循环、无限循环和迭代。`0..3` 生成 0、1、2，`0..=3` 还包含 3。`for next() is .Some(x)` 在模式不再匹配时结束。`continue` 从下一轮开始，`break label` 可以离开外层循环。",
    "Use `for` with a condition, an iterator or just a block. `0..3` yields 0, 1 and 2. `0..=3` also includes 3. `for next() is .Some(x)` stops when the pattern fails. `continue` starts another iteration and `break label` exits an enclosing loop."),
  example("lin", "search.lin", `pub fun Main() -> I64 {
    var found = 0
    outer: for a in 1..=5 {
        for b in 1..=5 {
            if a * b == 12 {
                found = a
                break outer
            }
        }
    }
    let message = if found > 0 { "found \${found}" } else { "missing" }
    Println(message)
    0
}`),
  p("块末尾的表达式可以产生值。让 `else` 与前面的右花括号处在同一行，否则换行可能终止前一个表达式并触发 `SYN014`。花括号中的字段与分支用换行或分号分隔，实参用逗号。",
    "A block can produce its final expression as a value. Keep `else` on the same line as the preceding closing brace. A newline can terminate the expression and trigger `SYN014`. Separate fields and arms with newlines or semicolons and arguments with commas."),
  related("for-loops", "8-4")
);

export const parameters = topic("parameters", "原位修改与可变参数", "In-place updates and variadic calls",
  p("函数默认按值接收参数。`var` 形参需要一个可写位置，调用时也要标记 `var`，编译器会拒绝临时表达式。`...T` 只能出现在末尾，函数体里按只读 `Slice[T]` 使用。",
    "Parameters are passed by value by default. A `var` parameter requires writable storage marked `var` at the call site. Temporaries do not qualify. A final `...T` parameter is a read-only `Slice[T]` in the function body."),
  example("lin", "sum.lin", `fun Add(var total: I64, items: ...I64) {
    for item in items { total += item }
}

pub fun Main() -> I64 {
    var n = 0
    Add(var n, 1, 2)
    let more = [3, 4]
    Add(var n, ...more.AsSlice())
    Println("\${n}")
    0
}`),
  p("已有切片可以直接展开转发。一个可变参数位置要么传一串元素，要么展开一个切片。`var` 形参不能被闭包或 `spawn` 捕获。",
    "Forward an existing slice with a spread. Supply either individual elements or one spread slice for the variadic slot. Closures and `spawn` cannot capture a `var` parameter."),
  related("functions", "6-2")
);

export const fields = topic("fields", "只读字段、解构与类型别名", "Read-only fields, destructuring and aliases",
  p("字段默认在模块内可见。`pub` 开放读取，`let` 限制构造后的修改。若有其他模块不可见的字段，应提供公开构造方法。字段声明可以给出默认值，函数形参没有默认值。",
    "Fields are module-private by default. `pub` exposes a field and `let` prevents reassignment after construction. Offer a public constructor when some fields are private. Fields can have defaults. Function parameters cannot."),
  example("lin", "dimensions.lin", `alias Pixels = I64

struct Image {
    let width: Pixels
    let height: Pixels
    scale: I64 = 1
}

fun Size(img: Image) -> struct(Pixels, Pixels) {
    .(img.width * img.scale, img.height * img.scale)
}

pub fun Main() -> I64 {
    var img = Image{ width: 32; height: 24 }
    img.scale = 2
    let .(w, h) = Size(img)
    Println("\${w} x \${h}")
    0
}`),
  p("`alias Pixels = I64` 是透明别名，两者可以互换。若要在类型检查时区分像素和秒数，用独立的 `struct` 包装。位置匿名结构用 `.(a, b)`，具名匿名结构用 `.{ w: 32; h: 24 }`，可用相应的 `let` 模式拆开。",
    "An `alias Pixels = I64` alias is interchangeable with its target. Wrap the number in a distinct `struct` to distinguish pixels from seconds. Use `.(a, b)` for a positional anonymous struct or `.{ w: 32; h: 24 }` for a named one, then destructure with the corresponding `let` pattern."),
  related("structs-methods", "4-4")
);

export const patterns = topic("patterns", "模式、守卫与穷尽性", "Patterns, guards and exhaustiveness",
  p("`match` 依次尝试各分支，守卫在模式绑定后执行。`|` 可以合并多个备选模式。守卫可能为假，因此带守卫的分支不能独自证明覆盖某一变体。仅关心成功的一种形状时用 `if … is …`。",
    "`match` tries arms in order and evaluates guards after binding. Combine alternatives with `|`. A guard may fail, so a guarded arm alone cannot prove coverage of a variant. Use `if … is …` when only one shape matters."),
  example("lin", "packet.lin", `fun PayloadSize(data: Slice[U8]) -> ?I64 {
    match data {
        [76, 73, 78, ...rest] if rest.Len() > 0 => .Some(rest.Len())
        _ => .None
    }
}

pub fun Main() -> I64 {
    for input in ["LIN42", "LIN", "?"] {
        Println("\${input}: \${PayloadSize(input.Bytes()) ?? -1}")
    }
    0
}`),
  p("`[a, b, ...rest]` 至少匹配两个元素，`[a, b]` 必须刚好两个。普通 `let` 解构必须保证成功，因此精确长度的数组可以直接拆，长度未知的列表或切片需要先匹配。",
    "`[a, b, ...rest]` needs at least two elements. `[a, b]` requires exactly two. A plain `let` pattern must always succeed. Destructure a fixed-size array directly, but match a list or slice of unknown length first."),
  related("sequence-patterns", "8-3")
);

export const propagation = topic("propagation", "选择 try、?? 还是 match", "Choosing try, ?? or match",
  table([["写法", "Form"], ["成功时", "Success"], ["缺失或出错时", "Absent or failed"]],
    ["`try expr`", ["取出内部值", "Unwrap"], ["从当前函数返回 `.None` 或同错误类型的 `.Err(e)`", "Return `.None` or `.Err(e)` with the same error type"]],
    ["`expr ?? fallback`", ["使用内部值", "Use the value"], ["此时才计算默认值", "Evaluate the fallback now"]],
    ["`value?.field` / `value?[i]`", ["访问成员或下标", "Access a member or index"], ["接收者为 `.None` 时跳过访问", "Skip access for an absent receiver"]],
    ["`match expr`", ["解构、转换或返回", "Destructure, convert or return"], ["可以保留错误、补充上下文或转换类型", "Preserve, annotate or translate the error"]]),
  p("可选下标访问只检查容器是否存在。容器存在时，下标仍须有效。要处理未知长度可使用 `Get`。从 `Option` 转为带错误原因的 `Result` 时，先给缺失值分配一个错误。",
    "Optional indexing checks that the receiver exists. An index into a present container must still be valid. Use `Get` for an unknown length. Give absence a reason when converting an `Option` to a `Result`."),
  example("lin", "ports.lin", `import std.strings

enum PortError { Invalid; OutOfRange(I64) }

fun Port(input: String) -> I64 ! PortError {
    let n = match I64.Parse(input.Trim()) {
        .Some(value) => value
        .None => return .Err(.Invalid)
    }
    if n < 1 || n > 65535 { return .Err(.OutOfRange(n)) }
    .Ok(n)
}

pub fun Main() -> I64 {
    match Port(" 70000 ") {
        .Ok(n) => Println("port \${n}")
        .Err(.Invalid) => Println("expected an integer")
        .Err(.OutOfRange(n)) => Println("invalid port: \${n}")
    }
    0
}`),
  related("typed-errors", "5-4")
);

export const recovery = topic("recovery", "panic、recover 与清理顺序", "Panic, recovery and cleanup",
  p("用 `panic` 报告程序无法继续维持的不变量。原生程序可以在请求或任务边界用 `recover` 把结果变为 `T ! String`。`defer` 按登记的反序在函数退出时执行，提前返回也会触发。循环中多次登记会积累清理动作。",
    "Use `panic` for a broken invariant. A native request or task boundary can use `recover` to turn the result into `T ! String`. Deferred actions run in reverse registration order at function exit, including early returns. Repeated registration in a loop accumulates work."),
  example("lin", "recover.lin", `fun Read(n: I64) -> I64 {
    defer { Println("release") }
    if n < 0 { panic "negative size" }
    n
}

pub fun Main() -> I64 {
    match recover { Read(-1) } {
        .Ok(n) => Println("\${n}")
        .Err(message) => Println(message)
    }
    0
}`),
  p("运行 `lin run recover.lin`，先看到 `release`，再看到错误消息。不能用 `try`、`return`、`break` 或 `continue` 跳出清理块或恢复边界。",
    "Run `lin run recover.lin` to see `release` before the error. Control flow cannot jump out of a deferred action or recovery boundary via `try`, `return`, `break` or `continue`."),
  related("defer", "8-5")
);

export const methods = topic("methods", "泛型方法与静态 Trait 调用", "Generic methods and static trait calls",
  p("`def[T] Pair[T]` 的 `T` 来自接收者，方法可以再声明一个 `[U]`，由本次调用决定。Trait 中省略 `self` 的方法通过类型调用，`Self` 对应实现该 Trait 的具体类型。",
    "In `def[T] Pair[T]` the receiver supplies `T`. A method can introduce its own `[U]` per call. Call a trait method without `self` on the type. `Self` stands for the concrete implementing type."),
  example("lin", "factory.lin", `trait Make {
    fun New(value: I64) -> Self
}

struct Count { n: I64 }
def Count: Make {
    pub fun New(value: I64) -> Count { Count{ n: value } }
}

fun FromValue[T](n: I64) -> T where T: Make {
    T.New(n)
}

pub fun Main() -> I64 {
    let c = FromValue[Count](19)
    Println("\${c.n}")
    0
}`),
  p("在 `where` 子句中，用 `T: A & B` 要求同一个类型同时满足两项约束。约束不同的参数时写成 `where T: A, U: B`。只在调用点无法推导出类型时才需要手动传类型参数，例如这里的 `FromValue[Count](19)`。",
    "Use `T: A & B` in a `where` clause to require both traits on a single type. Write `where T: A, U: B` to bound two parameters separately. Supply explicit arguments when inference needs help, as in `FromValue[Count](19)`."),
  related("generics", "4-11")
);

export const conditional = topic("conditional", "把约束加在实现上", "Conditional trait implementations",
  p("下面的 `Measure` 表示可以计数。`Row` 实现了它。希望 `List[Row]` 也能传给同一个 `Count` 函数，并把每行的长度相加。把 `where T: Measure` 写在 `def` 上，就可以在实现中调用每个元素的 `Size()`。",
    "`Row` implements the local `Measure` trait. A list of rows should work with the same `Count` function, adding up the sizes of individual rows. Placing `where T: Measure` on the `def` gives the implementation access to each element’s `Size()` method."),
  example("lin", "measure.lin", `trait Measure { fun Size(self) -> I64 }

struct Row { cells: I64 }

def Row: Measure {
    fun Size(self) -> I64 { self.cells }
}

def[T] List[T]: Measure where T: Measure {
    fun Size(self) -> I64 {
        var total = 0
        for row in self { total += row.Size() }
        total
    }
}

fun Count[T](items: T) -> I64 where T: Measure {
    items.Size()
}

pub fun Main() -> I64 {
    let rows = [Row{ cells: 4 }, Row{ cells: 5 }]
    Println("\${Count(rows)}")
    0
}`),
  p("程序输出 `9`。这个实现也适用于嵌套的 `List[List[Row]]`。换成 `List[I64]` 就无法满足这里声明的约束。`Measure` 在当前模块定义，因此可以为外部的 `List` 实现它。",
    "The program prints `9`. The same implementation works recursively for `List[List[Row]]`. With these definitions `List[I64]` cannot satisfy the bound. Defining `Measure` locally lets the module implement it for an external type such as `List`."),
  related("conditional-impl", "4-11")
);

export const dynamic = topic("dynamic", "从静态约束到 dyn", "From static bounds to dyn",
  p("泛型函数的每次调用有一个具体类型。要在同一组数据中存放不同实现，使用 `dyn Trait`。对象通过虚表调用方法。需要接收另一个 `Self` 的方法要求调用方知道具体类型，因此不能直接这样装箱。",
    "A generic call has a concrete type. Use `dyn Trait` for a collection containing different implementations. Calls go through a vtable. A method accepting another `Self` requires the concrete type and prevents this boxing."),
  example("lin", "labels.lin", `trait Label { fun Text(self) -> String }
struct File { name: String }
struct Page { n: I64 }

def File: Label { pub fun Text(self) -> String { self.name } }
def Page: Label { pub fun Text(self) -> String { "page \${self.n}" } }

pub fun Main() -> I64 {
    let rows: List[dyn Label] = [File{ name: "notes" }, Page{ n: 3 }]
    for row in rows {
        Println(row.Text())
        if row.Downcast[Page]() is .Some(page) {
            Println("next: \${page.n + 1}")
        }
    }
    0
}`),
  p("`Is[T]()` 判断具体类型。`Downcast[T]()` 成功返回 `.Some(^T)`，不匹配则返回 `.None`。目标必须是具体类型。若每种实现都有同一操作，优先把它放在 Trait 上。",
    "`Is[T]()` checks a concrete type. `Downcast[T]()` returns an optional managed reference to that type. Use a concrete target. Put operations shared by all implementations on the trait."),
  related("dyn-trait", "4-9")
);

export const extensions = topic("extensions", "扩展方法、派生与运算符", "Extensions, derives and operators",
  p("`def Type` 可以为已有类型增加方法。扩展只在定义它的模块和显式导入该模块的作用域生效。固有方法优先。如果两个扩展同名导致 `SEM051`，缩小导入范围或改用具名函数。",
    "A `def Type` block can extend an existing type. An extension is visible in its defining module and scopes that explicitly import that module. Inherent methods win. Resolve `SEM051` by narrowing imports or using a named function."),
  example("lin", "distance.lin", `struct Distance { metres: I64 }

def Distance: Add {
    pub fun Add(self, other: Distance) -> Distance {
        Distance{ metres: self.metres + other.metres }
    }
}

pub fun Main() -> I64 {
    let walk = Distance{ metres: 400 } + Distance{ metres: 600 }
    Println("\${walk.metres} m")
    0
}`),
  p("`Eq`、`Ord`、`Add` 等内建 Trait 决定对应运算符。若按字段比较就符合需求，可用 `@Derive(.Ord, .ToString)`。实现 Trait 时，类型或 Trait 至少有一方须在本模块定义，且同一组合只能有一份实现。",
    "Built-in traits such as `Eq`, `Ord` and `Add` determine operators. Use `@Derive(.Ord, .ToString)` if field-wise behavior fits. To implement a trait, define either the trait or the type in this module. Each pair has just one implementation."),
  related("operator-traits", "6-4")
);

export const iteration = topic("iteration", "迭代器与惰性序列", "Iterators and lazy sequences",
  p("实现 `Iter[T]` 时，`Next(var self) -> ?T` 每次返回一个元素，`.None` 表示结束。已有列表、数组或切片可通过 `Seq()` 建立惰性管道。`Filter`、`Map`、`Take` 描述步骤，`Fold` 或 `ToList` 才消费结果。",
    "Implement `Iter[T]` with `Next(var self) -> ?T`, returning `.None` at the end. Start a lazy pipeline with `Seq()` on a list, array or slice. `Filter`, `Map` and `Take` describe steps. `Fold` or `ToList` consumes results."),
  example("lin", "pipeline.lin", `pub fun Main() -> I64 {
    let total = [1, 2, 3, 4, 5, 6].Seq()
        .Filter { n => n % 2 == 0 }
        .Take(2)
        .Fold(0) { sum, n => sum + n }
    Println("\${total}") // 6
    0
}`),
  p("把尾随 Lambda 当成最后一个实参。只有这个参数时可以省略空括号。上例把 `Take(2)` 放在过滤之后，所以得到的是前两个偶数。链式调用换行时，缩进下一行的前导点。",
    "A trailing lambda supplies the last argument. Empty parentheses are optional when it is the only argument. Placing `Take(2)` after the filter keeps the first two even numbers. Indent the leading dot of each continuation line."),
  related("seq-pipeline", "8-4")
);

export const compileTime = chapter("compile-time", "注解与编译期配置", "Attributes and build inputs",
  "按目标裁剪代码、传入编译参数、嵌入资源，并为代码生成器提供结构化信息。",
  "Select declarations by target, supply constants, embed assets and pass structured metadata to generators.",
  topic("when", "按目标选择声明", "Select declarations by target",
    p("`@When` 在类型检查前选择声明。将相同条件的声明放在同一个块里。选择文件、网络或线程代码时应优先检查能力位。使用 `lin targets --format json` 查看目标能力，`lin check --target wasm32-wasi` 检查另一组分支。",
      "`@When` selects declarations before type checking. Group declarations sharing a condition. Prefer capability checks for files, networking and threads. Inspect capabilities with `lin targets --format json` and check other branches with `lin check --target wasm32-wasi`."),
    example("lin", "platform.lin", `@When(BuildTarget.HAS_THREADS)
fun Mode() -> String { "workers" }

@When(!BuildTarget.HAS_THREADS)
fun Mode() -> String { "single thread" }

pub fun Main() -> I64 {
    Println(Mode())
    0
}`),
    table([["编译期查询", "Compile-time query"], ["如何选择", "What to check"]],
      ["`BuildTarget.OS`, `BuildTarget.ARCH`", ["平台和指令集，例如 `.Linux` 和 `.AArch64`。`BuildTarget.IS_UNIX` 判断类 Unix 目标。", "Platform and instruction set, e.g. `.Linux` and `.AArch64`. `BuildTarget.IS_UNIX` identifies Unix-like targets."]],
      ["`BuildTarget.POINTER_WIDTH`", ["指针位宽为 32 或 64，单位是位。", "Pointer width in bits, either 32 or 64."]],
      ["`BuildTarget.MODE`, `BuildTarget.IS_TEST`", ["用 `.Normal`、`.Test`、`.Bench`、`.Fuzz` 区分构建模式。后三种都令 `IS_TEST` 为真。", "Distinguish `.Normal`, `.Test`, `.Bench` and `.Fuzz`. `IS_TEST` is true for the latter three modes."]],
      ["`BuildTarget.HAS_FS`, `BuildTarget.HAS_NET`, `BuildTarget.HAS_PROCESS`", ["分别检查文件系统、网络、进程与环境访问能力。实际运行时仍可能遇到权限错误。", "Test support for files, networking or process and environment access. Runtime permissions can still deny an operation."]],
      ["`BuildTarget.HAS_THREADS`, `BuildTarget.IS_BARE`", ["选择并发或串行实现，区分是否处于 `bare` 无运行时模式。", "Select a concurrent or serial implementation and check whether the build is in `bare` runtime-free mode."]]),
    p("`BuildTarget.Feature(\"trace\")` 查询当前包的<a href=\"#projects/features\">功能开关</a>。如果导入的模块也依赖该功能，把 `@file:When` 写在导入之前，整份文件会按条件参与编译。",
      "`BuildTarget.Feature(\"trace\")` queries a <a href=\"#projects/features\">package feature</a>. If an import depends on the feature too, put `@file:When` before imports to select the entire file."),
    related("when-target", "11-3")),
  topic("params", "传入 -P 与 @BuildParam", "Supply -P and @BuildParam",
    p("按优先级依次使用命令行、`lin.toml` 的 `[params]` 和常量初始值。省略初始值表示必须提供参数。名称拼错或无人使用时，命令行参数会触发 `WARN006`。",
      "The command line overrides `[params]` in `lin.toml`, which overrides the constant initializer. Omitting the initializer makes the parameter required. An unused command-line parameter triggers `WARN006`."),
    example("lin", "params.lin", `@BuildParam("limit")
const LIMIT: I64 = 10

pub fun Main() -> I64 {
    Println("limit=\${LIMIT}, trace=\${BuildTarget.ParamBool("trace")}")
    0
}`),
    example("bash", "CLI", "lin run params.lin -P limit=42 -P trace"),
    p("`BuildTarget.Param`、`BuildTarget.ParamInt`、`BuildTarget.ParamBool` 分别读取字符串、整数、布尔值。缺省值是空字符串、0、false。传递运行时参数则用 `lin run -- arg`。构建参数会进入产物，不要用它保存凭据。",
      "`BuildTarget.Param`, `BuildTarget.ParamInt` and `BuildTarget.ParamBool` read strings, integers and booleans, defaulting to the empty string, zero and false. Pass runtime arguments with `lin run -- arg`. Keep secrets out of compiled values."),
    related("build-params", "11-4")),
  topic("embed", "将资源嵌入产物", "Embed resources",
    p("在源文件旁创建 `welcome.txt`，写入一行文字。把下列代码保存为 `main.lin`，运行 `lin run main.lin`。更改文本后重新构建才会看到新内容。",
      "Create `welcome.txt` next to the source file and add a line of text. Save the code as `main.lin` and run `lin run main.lin`. Rebuild after changing the resource."),
    example("lin", "main.lin", `@Embed("welcome.txt")
const WELCOME: String

pub fun Main() -> I64 {
    Println(WELCOME)
    0
}`),
    p("`@Embed` 的相对路径以声明所在的文件为基准。二进制用 `Slice[U8]`，目录或 glob 用 `core.embed.Fs` 并通过 `Get` 或 `GetString` 查询。被 `@When` 裁掉的资源不会读取。",
      "`@Embed` resolves paths relative to the declaring file. Use `Slice[U8]` for binary data or `core.embed.Fs` for directories and globs, with `Get` or `GetString` for lookup. A resource excluded by `@When` is never read."),
    p("文件允许缺失时，在单文件声明上写 `@Embed(\"welcome.txt\", optional: true)`。缺少文件会得到空字符串或空字节切片，与空文件的值相同。必需资源应保留默认检查，以便在构建时发现路径错误。",
      "Use `@Embed(\"welcome.txt\", optional: true)` for an optional file. A missing file yields an empty string or byte slice, just like an empty file. Keep the default check for required assets so a bad path fails the build."),
    related("build-params", "11-4")),
  topic("attributes", "注解的范围与用途", "Attribute scope and uses",
    p("声明级注解写在目标前。文件级注解如 `@file:NoGc` 放在导入前。自定义注解用 `@Attribute` 修饰结构体并声明可用位置，生成器负责解释元数据。",
      "Put an attribute before its declaration. File attributes such as `@file:NoGc` precede imports. Define custom metadata with `@Attribute` on a struct, specifying its allowed targets. A generator can interpret it."),
    table([["场景", "Task"], ["常用注解", "Attributes"], ["何时使用", "When to use"]],
      [["公开 API", "Public API"], "`@Deprecated`, `@Suppress`", ["给出迁移建议，局部抑制已核实的警告。", "Supply migration guidance or suppress reviewed warnings locally."]],
      [["类型行为", "Type behavior"], "`@Derive`, `@serde.Serializable`", ["生成比较、显示或编解码逻辑。", "Generate comparisons, display or codecs."]],
      [["控制流", "Control flow"], "`@NoReturn`, `@TailRec`, `@Inline`, `@Cold`", ["声明不返回或检查尾递归，向优化器提供提示。", "Declare divergence, check tail calls or guide optimization."]],
      [["底层布局", "Layout"], "`@ReprC`, `@Packed`, `@Align`, `@Union`", ["对接二进制布局前先检查对齐和字段限制。", "Check alignment and field restrictions before binary interop."]],
      [["调用边界", "Call boundaries"], "`@Unsafe`, `@NoGc`, `@Bare`", ["`@Unsafe` 只影响函数体。要求调用者进入 `unsafe` 时写 `unsafe fun`。其余两项分别限制托管分配、运行时依赖。", "`@Unsafe` applies to the body. Use `unsafe fun` for caller obligations. The other two restrict GC allocation and runtime dependencies respectively."]],
      [["全局分配器", "Allocator"], "`@GlobalAllocator`", ["全程序最多一处，类型须实现 `core.alloc.Allocator`，各分配器方法都要满足 `@NoGc`。", "Choose at most one implementation of `core.alloc.Allocator` per program. Its allocator methods must be `@NoGc`."]],
      [["内建声明", "Intrinsics"], "`@Intrinsic`", ["由编译器提供实现，仅限 `core` 和 `std`。用户代码直接调用这些接口。", "The compiler supplies the implementation. Only `core` and `std` can declare these intrinsics. Call them directly from user code."]],
      [["测试", "Testing"], "`@Test`, `@Bench`, `@Fuzz`", ["交给相应测试驱动发现和执行。", "Let the corresponding runner discover the function."]]),
    p("需要多项声明共享同一注解时，可以用 `{ ... }` 包成一组。这个例子对两个函数都指定了 `@Inline(false)`。",
      "Wrap declarations in `{ ... }` to apply one attribute to the whole group. Both functions below have `@Inline(false)`."),
    example("lin", "group.lin", `@Inline(false) {
    fun First() -> I64 { 1 }
    fun Second() -> I64 { 2 }
}

pub fun Main() -> I64 {
    Println("\${First() + Second()}")
    0
}`),
    related("std-serde", "11-2")),
  topic("custom", "定义注解，检查元数据", "Define attributes and inspect metadata",
    p("用 `@Attribute` 指定适用位置。这里的 `Route` 只能用于函数。字段按声明顺序接收位置参数，也可按名字指定。省略 `method` 时取字段默认值。注解参数需要是编译期常量。",
      "Set allowed targets with `@Attribute`. This `Route` is valid on functions. Arguments can be positional in field order or named. An omitted `method` takes its field default. Attribute arguments must be compile-time constants."),
    example("lin", "routes.lin", `@Attribute(targets: [.Func])
struct Route {
    path: String
    method: String = "GET"
}

@Route("/items")
fun ListItems() -> String { "items" }

@Route("/items", method: "POST")
fun AddItem() -> String { "created" }

pub fun Main() -> I64 {
    Println(ListItems())
    0
}`),
    example("bash", "CLI", "lin inspect routes.lin --format json"),
    p('在输出中查找 `ListItems` 和 `AddItem` 的注解。`Main` 只执行显式调用，标签本身不会注册 HTTP 路由。要让工具读取声明并生成代码，见<a href="#tooling/route-count">自定义生成器</a>。默认禁止同一个注解重复标记同一声明，允许重复时显式指定 `allowMultiple: true`。',
      'Look up the attributes on `ListItems` and `AddItem` in the output. `Main` executes the explicit call. Tags alone do not register HTTP routes. A <a href="#tooling/route-count">custom generator</a> can read these declarations and emit code. A single attribute may appear only once per declaration unless you specify `allowMultiple: true`.'),
    related(null, "11-1"))
);
