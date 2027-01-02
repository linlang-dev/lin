// One runnable program per lesson. Both languages and the reference answer share it.
import { original, corrected } from "../contract-example.js";

const pair = (zh, en = zh) => ({ zh, en });
const guide = (section, zh, en) => [zh, "guide/index.html#" + section, en];

function exercise(starter, answer, checks) {
  return { exercise: true, code: starter + "\n\n" + checks, solution: answer + "\n\n" + checks };
}

const intro = pair("基础语法", "Basics");
const data = pair("类型与集合", "Types and collections");
const errors = pair("可选值与错误", "Optionals and errors");
const reuse = pair("泛型与 Trait", "Generics and traits");
const explore = pair("内存与工具链", "Memory and tooling");

export const lessons = [
  // Basics
  {
    id: "hello",
    chapter: intro,
    file: "main.lin",
    previousIds: ["source-notes"],
    title: pair("程序入口", "Program entry point"),
    topics: pair("Main · Println"),
    body: pair(
      'Lin 程序从 `pub fun Main()` 开始执行。`pub` 表示公开，`fun` 声明函数。\n`Println` 输出一行文本，无需导入。\n`Main` 正常返回时退出码为 `0`。也可以写成 `pub fun Main() -> I64`，用返回值指定退出码。',
      'A Lin executable starts in `pub fun Main()`. The keyword `pub` makes the function public and `fun` declares it.\n`Println` prints a line and requires no import.\nA normal return sets the exit status to `0`. Use `pub fun Main() -> I64` to return an explicit status.'
    ),
    docs: [
      guide("getting-started/hello-world", "程序入口", "Entry point"),
      guide("language-basics/functions-imports", "函数与导入", "Functions and imports"),
      guide("language-basics/source", "源码与注释", "Source and comments")
    ],
    code: `pub fun Main() {
    Println("Hello, Lin!")
}`
  },
  {
    id: "variables",
    chapter: intro,
    file: "bindings.lin",
    previousIds: ["format-text"],
    title: pair("变量与常量", "Variables and constants"),
    topics: pair("let · var · const"),
    body: pair(
      '`let` 声明的变量不能重新赋值，`var` 声明的变量可以。`const` 声明编译期常量。\n类型写在名称之后。省略类型时，编译器根据初始值推断。\n字符串中的 `${表达式}` 会替换为表达式的值。',
      'A name bound with `let` cannot be reassigned. `var` declares a mutable variable and `const` a compile-time constant.\nA type annotation follows the name. If omitted, the compiler infers the type from the initializer.\n`${expr}` inserts the value of an expression into a string.'
    ),
    docs: [
      guide("language-basics/bindings", "绑定与常量", "Bindings"),
      guide("language-basics/text", "字符串插值", "Interpolation")
    ],
    code: `const N: I64 = 4

pub fun Main() {
    let x = 1
    var y = x
    y += N
    Println("\${x}, \${y}")
}`
  },
  {
    id: "imports",
    chapter: intro,
    file: "imports.lin",
    previousIds: ["std-path-rand"],
    title: pair("模块导入", "Imports"),
    topics: pair("import · as"),
    body: pair(
      '`import core.math` 导入模块，默认使用路径的最后一段 `math` 作为模块名。\n`as` 指定别名。花括号中的名称可以直接使用。',
      '`import core.math` imports a module. By default, its local name is the last component of the path, `math`.\n`as` supplies an alias. Names imported in braces can be used directly.'
    ),
    docs: [
      guide("language-basics/functions-imports", "模块与可见性", "Modules"),
      guide("libraries/layers", "core 与 std", "core and std")
    ],
    code: `import core.math as m
import core.math { AbsI64 }

pub fun Main() {
    let n = AbsI64(-3)
    Println("\${m.MaxI64(n, 2)}")
}`
  },
  {
    id: "scalars",
    chapter: intro,
    file: "numbers.lin",
    previousIds: ["numbers-limits"],
    title: pair("数值类型与转换", "Numeric types and conversions"),
    topics: pair("I64 · U8 · F64 · as"),
    body: pair(
      '`I64` 是 64 位有符号整数，`U8` 是 8 位无符号整数，`F64` 是 64 位浮点数。\n未指定类型时，整数字面量默认为 `I64`。`0x` 和 `0b` 分别表示十六进制和二进制。\n`as` 显式转换类型。这里先将两个字节扩展为 `U16`，再用左移和按位或合成一个整数。',
      '`I64` is a signed 64-bit integer, `U8` an unsigned 8-bit integer, and `F64` a 64-bit floating-point number.\nInteger literals default to `I64`. The prefixes `0x` and `0b` indicate hexadecimal and binary.\n`as` performs an explicit conversion. Widen both bytes to `U16` before combining them with a left shift and bitwise OR.'
    ),
    docs: [
      guide("language-basics/scalars", "基本类型", "Scalar types"),
      guide("language-basics/numbers", "数值运算", "Arithmetic")
    ],
    code: `pub fun Main() {
    let hi: U8 = 0x01
    let lo: U8 = 0b0000_0101
    let n = ((hi as U16) << 8) | (lo as U16)
    Println("\${n}, \${n as F64 / 2.0}")
}`
  },
  {
    id: "if-expr",
    chapter: intro,
    file: "abs.lin",
    title: pair("函数与 if 表达式", "Functions and if expressions"),
    topics: pair("fun · if · else"),
    body: pair(
      '参数类型写在参数名之后，返回类型写在 `->` 之后。\n`if` 的条件必须是 `Bool`，即 `true` 或 `false`。`if` 表达式的值由实际执行的分支决定。\n函数体末尾的表达式给出返回值，也可以用 `return` 提前返回。',
      'Parameter types follow parameter names. The return type follows `->`.\nThe condition of an `if` must be a `Bool`, either `true` or `false`. An `if` expression takes its value from the selected branch.\nThe last expression in a function body supplies its return value. Use `return` to exit early.'
    ),
    docs: [
      guide("language-basics/functions-imports", "函数", "Functions"),
      guide("language-basics/control-flow", "条件表达式", "Conditionals")
    ],
    code: `fun Abs(n: I64) -> I64 {
    if n < 0 { -n } else { n }
}

pub fun Main() {
    Println("\${Abs(-3)}")
}`
  },
  {
    id: "functions",
    chapter: intro,
    file: "parameters.lin",
    title: pair("可变形参", "Mutable parameters"),
    topics: pair("var"),
    body: pair(
      '普通形参按值传递，不能在函数里重新赋值。`var` 形参允许函数修改调用方的变量。\n调用时也要写 `var`。实参必须是可写的位置，不能是常量或临时值。',
      'Ordinary parameters are passed by value and cannot be reassigned. A `var` parameter lets the function modify the caller’s variable.\nThe call also requires `var`. The argument must be a writable location. Constants and temporary values are invalid.'
    ),
    docs: [
      guide("language-basics/parameters", "函数参数", "Parameters")
    ],
    code: `fun Inc(var n: I64) {
    n += 1
}

pub fun Main() {
    var n = 1
    Inc(var n)
    Println("\${n}")
}`
  },
  {
    id: "for-loops",
    chapter: intro,
    file: "sum.lin",
    previousIds: ["variadic", "labeled-loops"],
    title: pair("循环与可变参数", "Loops and variadic parameters"),
    topics: pair("for · in · ...T"),
    body: pair(
      '`for x in xs` 依次遍历 `xs` 的元素。`for 条件 { ... }` 在条件为真时重复执行。`break` 结束循环，`continue` 进入下一轮。\n末尾参数 `xs: ...I64` 接收零个或多个整数。函数体内的 `xs` 是只读切片，类型为 `Slice[I64]`。',
      '`for x in xs` iterates over the elements of `xs`. `for condition { ... }` repeats while the condition is true. Use `break` to exit a loop and `continue` to start the next iteration.\nA final parameter `xs: ...I64` accepts zero or more integers. Inside the function, `xs` is a read-only `Slice[I64]`.'
    ),
    docs: [
      guide("language-basics/loops", "循环", "Loops"),
      guide("language-basics/parameters", "可变参数", "Variadic parameters")
    ],
    code: `fun Sum(xs: ...I64) -> I64 {
    var sum = 0
    for x in xs {
        sum += x
    }
    sum
}

pub fun Main() {
    Println("\${Sum(1, 2, 3)}")
}`
  },
  {
    id: "defer",
    chapter: intro,
    file: "defer.lin",
    previousIds: ["panic-recover"],
    title: pair("延迟执行", "Deferred execution"),
    topics: pair("defer · 0..3"),
    body: pair(
      '`defer` 登记的操作在函数退出时按相反顺序执行。提前 `return` 也会触发这些操作。\n`0..3` 不含右端点，循环依次取 `0`、`1`、`2`。每轮登记一次，因此先输出 `done`，再输出 `2`、`1`、`0`。',
      '`defer` schedules an action for function exit. Actions run in reverse order of registration, even on an early `return`.\n`0..3` excludes its upper bound. The loop registers one action for each of `0`, `1` and `2`, so the program prints `done`, then `2`, `1`, `0`.'
    ),
    docs: [
      guide("types-errors/recovery", "defer、panic 与 recover", "defer, panic and recover")
    ],
    code: `pub fun Main() {
    for i in 0..3 {
        defer { Println("\${i}") }
    }
    Println("done")
}`
  },
  {
    id: "ex-basics",
    chapter: intro,
    file: "even.lin",
    title: pair("偶数求和", "Sum of even integers"),
    topics: pair("for · if · %"),
    body: pair(
      '实现 `SumEven`，返回所有偶数之和。没有偶数时返回 `0`。\n`%` 是取余运算符。三个调用应依次得到 `0`、`6`、`-2`。',
      'Implement `SumEven` to return the sum of all even arguments, or `0` if none are even.\nThe `%` operator computes the remainder. The three calls should return `0`, `6` and `-2`.'
    ),
    hint: pair(
      '`x % 2 == 0` 时，将 `x` 加入累加值。',
      'Add `x` to the sum when `x % 2 == 0`.'
    ),
    docs: [
      guide("language-basics/control-flow", "条件表达式", "Conditionals"),
      guide("language-basics/loops", "循环", "Loops")
    ],
    ...exercise(
      `fun SumEven(xs: ...I64) -> I64 {
    // TODO
    0
}`,
      `fun SumEven(xs: ...I64) -> I64 {
    var sum = 0
    for x in xs {
        if x % 2 == 0 { sum += x }
    }
    sum
}`,
      `pub fun Main() -> I64 {
    let a = SumEven()
    let b = SumEven(1, 2, 4)
    let c = SumEven(-2, 3)
    Println("\${a}, \${b}, \${c}")
    if a == 0 && b == 6 && c == -2 { 0 } else { 1 }
}`
    )
  },

  // Types and collections
  {
    id: "utf8-bytes",
    chapter: data,
    file: "strings.lin",
    previousIds: ["strings", "encode-bytes"],
    title: pair("字符串与字符", "Strings and characters"),
    topics: pair("String · U8 · Char"),
    body: pair(
      '`String` 是只读字节序列。`Len()` 返回字节数。`Bytes()` 按字节访问，`Chars()` 按 Unicode 标量值迭代。\nUTF-8 编码下，`A` 占 1 字节，`林` 占 3 字节。',
      'A `String` is a read-only sequence of bytes. `Len()` counts bytes. `Bytes()` exposes the bytes and `Chars()` iterates over Unicode scalar values.\nIn UTF-8, `A` occupies one byte and `林` occupies three.'
    ),
    docs: [
      guide("language-basics/text", "字符串", "Strings"),
      guide("libraries/encoding", "字节与编码", "Bytes and encoding")
    ],
    code: `pub fun Main() {
    let s = "A林"
    Println("\${s.Len()}")
    Println("\${s.Bytes()[0]}")
    for c in s.Chars() {
        Println("\${c}")
    }
}`
  },
  {
    id: "arrays",
    chapter: data,
    file: "array.lin",
    title: pair("数组与列表", "Arrays and lists"),
    topics: pair("Array[T, N] · List[T]"),
    body: pair(
      '`Array[T, N]` 包含 `N` 个 `T` 类型的元素。长度是数组类型的一部分。\n`List[T]` 的长度可以改变。`Push` 在末尾追加一个元素。\n`let` 限制变量的重新赋值，仍可通过列表的方法修改内容。',
      'An `Array[T, N]` contains `N` elements of type `T`. Its length is part of its type.\nA `List[T]` can grow. `Push` appends one element.\n`let` prevents reassignment of the binding. It still permits changes through the list’s methods.'
    ),
    docs: [
      guide("language-basics/collections", "数组与列表", "Arrays and lists"),
      guide("language-basics/bindings", "绑定", "Bindings")
    ],
    code: `pub fun Main() {
    let a: Array[I64, 3] = [1, 2, 3]
    let xs: List[I64] = [1, 2, 3]
    xs.Push(4)

    Println("\${a.Len()}, \${xs.Len()}")
    Println("\${a[0]}, \${xs[3]}")
}`
  },
  {
    id: "lists-slices",
    chapter: data,
    file: "slice.lin",
    previousIds: ["view-copy"],
    title: pair("切片", "Slices"),
    topics: pair("AsSlice · ToList"),
    body: pair(
      '`Slice[T]` 是一段连续元素的只读视图。`AsSlice()` 共享原有存储。\n`[1..3]` 选取下标 1 和 2 的元素。`ToList()` 将这些元素复制到新列表。\n修改 `xs[1]` 后，`s[0]` 变为 `9`，`copy[0]` 仍为 `2`。',
      'A `Slice[T]` is a read-only view of contiguous elements. `AsSlice()` shares the original storage.\n`[1..3]` selects indices 1 and 2. `ToList()` copies those elements into a new list.\nAfter the assignment to `xs[1]`, `s[0]` is `9` and `copy[0]` is still `2`.'
    ),
    docs: [
      guide("language-basics/collections", "集合", "Collections"),
      guide("language-basics/views", "切片与副本", "Slices and copies")
    ],
    code: `pub fun Main() {
    let xs = [1, 2, 3]
    let s = xs.AsSlice()[1..3]
    let copy = s.ToList()

    xs[1] = 9
    Println("\${s[0]}, \${copy[0]}")
}`
  },
  {
    id: "maps-sets",
    chapter: data,
    file: "map.lin",
    title: pair("映射与集合", "Maps and sets"),
    topics: pair("Map[K, V] · Set[T]"),
    body: pair(
      '`Map[K, V]` 将键映射到值。`Set` 写入或更新一项，`GetOr` 在键不存在时返回默认值。`for k, v in m` 遍历键值对。\n`Set[T]` 存储互不重复的元素。添加相同的元素不会增加集合长度。',
      'A `Map[K, V]` maps keys to values. `Set` inserts or updates an entry. `GetOr` returns a default for a missing key. `for k, v in m` iterates over key-value pairs.\nA `Set[T]` stores distinct elements. Adding an existing element leaves its size unchanged.'
    ),
    docs: [
      guide("language-basics/collections", "映射与集合", "Maps and sets")
    ],
    code: `pub fun Main() {
    let m = ["a": 1, "b": 2]
    m.Set("a", 3)
    Println("\${m.GetOr("a", 0)}, \${m.GetOr("c", 0)}")

    let s: Set[I64] = [1, 2, 2]
    s.Add(2)
    Println("\${s.Len()}")
}`
  },
  {
    id: "structs-methods",
    chapter: data,
    file: "counter.lin",
    previousIds: ["field-defaults"],
    title: pair("结构体与方法", "Structs and methods"),
    topics: pair("struct · def · var self"),
    body: pair(
      '`struct` 声明结构体。构造时省略的字段使用声明中的默认值。\n`def` 为类型定义方法。`self` 表示接收者，`var self` 允许方法修改接收者。',
      '`struct` declares a structure. Omitted fields take their declared defaults.\nA `def` block defines methods on a type. `self` is the receiver. A method with `var self` can modify it.'
    ),
    docs: [
      guide("types-errors/structs-methods", "结构体与方法", "Structs and methods"),
      guide("types-errors/fields", "字段默认值", "Field defaults")
    ],
    code: `struct Counter {
    n: I64 = 0
}

def Counter {
    fun Inc(var self) { self.n += 1 }
    fun Value(self) -> I64 { self.n }
}

pub fun Main() {
    var c = Counter{}
    c.Inc()
    Println("\${c.Value()}")
}`
  },
  {
    id: "anon-structs",
    chapter: data,
    file: "divmod.lin",
    title: pair("匿名结构与解构", "Anonymous structs and destructuring"),
    topics: pair("struct(T, U) · .(x, y)"),
    body: pair(
      '函数可以用匿名结构返回多个值。`struct(I64, I64)` 按位置声明两个字段。\n`.(q, r)` 按位置构造值。在 `let` 左侧，同样的写法将字段分别绑定到 `q` 和 `r`。',
      'A function can return multiple values in an anonymous struct. `struct(I64, I64)` declares two positional fields.\n`.(q, r)` constructs a value by position. On the left of `let`, the same syntax binds each field to a name.'
    ),
    docs: [
      guide("types-errors/structs-methods", "匿名结构", "Anonymous structs"),
      guide("language-basics/bindings", "解构", "Destructuring")
    ],
    code: `fun DivMod(a: I64, b: I64) -> struct(I64, I64) {
    .(a / b, a % b)
}

pub fun Main() {
    let .(q, r) = DivMod(17, 5)
    Println("\${q}, \${r}")
}`
  },
  {
    id: "enums",
    chapter: data,
    file: "enum.lin",
    previousIds: ["match-basics"],
    title: pair("枚举与模式匹配", "Enums and pattern matching"),
    topics: pair("enum · match"),
    body: pair(
      '`enum` 的每个变体都可以携带不同类型或数量的值。\n`match` 按顺序匹配变体并绑定其中的值。分支必须覆盖所有可能的情况。\n已知枚举类型时，`Shape.Rect(3, 4)` 可以简写为 `.Rect(3, 4)`。',
      'Variants of an `enum` may carry values of different types and arities.\n`match` tries patterns in order and binds the values they contain. The arms must cover every case.\nWhen the enum type is known, `.Rect(3, 4)` is short for `Shape.Rect(3, 4)`.'
    ),
    docs: [
      guide("types-errors/enums-match", "枚举与匹配", "Enums and match"),
      guide("types-errors/patterns", "模式与守卫", "Patterns and guards")
    ],
    code: `enum Shape { Point; Square(I64); Rect(I64, I64) }

fun Area(s: Shape) -> I64 {
    match s {
        .Point => 0
        .Square(x) => x * x
        .Rect(w, h) => w * h
    }
}

pub fun Main() {
    Println("\${Area(.Rect(3, 4))}")
}`
  },
  {
    id: "ex-collections",
    chapter: data,
    file: "count.lin",
    title: pair("频次统计", "Frequency counts"),
    topics: pair("Slice · Map"),
    body: pair(
      '实现 `Counts`，返回切片中每个整数的出现次数。\n空切片对应空映射。',
      'Implement `Counts` to map each integer in a slice to its number of occurrences.\nAn empty slice produces an empty map.'
    ),
    hint: pair(
      '`m.GetOr(x, 0)` 读出已有次数。用 `m.Set` 写回加一后的值。',
      'Read the current count with `m.GetOr(x, 0)` and write back the incremented count with `m.Set`.'
    ),
    docs: [
      guide("language-basics/collections", "映射与集合", "Maps and sets"),
      guide("language-basics/loops", "遍历", "Iteration")
    ],
    ...exercise(
      `fun Counts(xs: Slice[I64]) -> Map[I64, I64] {
    let m: Map[I64, I64] = [:]
    // TODO
    m
}`,
      `fun Counts(xs: Slice[I64]) -> Map[I64, I64] {
    let m: Map[I64, I64] = [:]
    for x in xs {
        m.Set(x, m.GetOr(x, 0) + 1)
    }
    m
}`,
      `pub fun Main() -> I64 {
    let m = Counts([2, 3, 2])
    let a = m.GetOr(2, 0)
    let b = m.GetOr(3, 0)
    Println("2: \${a}, 3: \${b}")
    if Counts([]).Len() != 0 { return 1 }
    if a == 2 && b == 1 && m.Len() == 2 { 0 } else { 1 }
}`
    )
  },

  // Optionals and errors
  {
    id: "sequence-patterns",
    chapter: errors,
    file: "patterns.lin",
    previousIds: ["pattern-guards", "ex-header"],
    title: pair("序列模式与守卫", "Sequence patterns and guards"),
    topics: pair("...rest · if"),
    body: pair(
      '`[]` 只匹配空序列。`[x, ...rest]` 匹配至少一个元素，`x` 是首元素，`rest` 是剩余部分。\n模式后的 `if` 称为守卫。模式匹配成功后才检查守卫。条件为假时继续尝试下一分支。',
      '`[]` matches only an empty sequence. `[x, ...rest]` matches a nonempty sequence, binding the first element to `x` and the remainder to `rest`.\nAn `if` after a pattern is a guard. It runs only when the pattern matches. If the guard is false, `match` tries the next arm.'
    ),
    docs: [
      guide("types-errors/patterns", "模式与守卫", "Patterns and guards")
    ],
    code: `fun Describe(xs: Slice[I64]) -> String {
    match xs {
        [] => "empty"
        [x, ...] if x < 0 => "negative head"
        [x, ...rest] => "\${x} and \${rest.Len()} more"
    }
}

pub fun Main() {
    Println(Describe([]))
    Println(Describe([-1]))
    Println(Describe([2, 3, 4]))
}`
  },
  {
    id: "option",
    chapter: errors,
    file: "option.lin",
    title: pair("可选值", "Optional values"),
    topics: pair("?T · ?. · ??"),
    body: pair(
      '`?T` 是 `Option[T]` 的简写。它的值是 `.Some(x)` 或 `.None`。\n`s?.Len()` 只在 `s` 有值时调用 `Len()`，结果的类型是 `?I64`。\n`??` 取出可选值。只有左侧为 `.None` 时才计算右侧的默认值。',
      '`?T` is short for `Option[T]`. Its values are `.Some(x)` and `.None`.\n`s?.Len()` calls `Len()` only when `s` holds a string. The result has type `?I64`.\n`??` unwraps the value. It evaluates the default on the right only if the left side is `.None`.'
    ),
    docs: [
      guide("types-errors/nullable", "可选值", "Optional values"),
      guide("types-errors/propagation", "可选访问", "Optional access")
    ],
    code: `fun Len(s: ?String) -> I64 {
    s?.Len() ?? 0
}

pub fun Main() {
    Println("\${Len(.Some("abc"))}")
    Println("\${Len(.None)}")
}`
  },
  {
    id: "maybe-try",
    chapter: errors,
    file: "parse.lin",
    previousIds: ["std-strings"],
    title: pair("用 try 传播空值", "Propagating absence with try"),
    topics: pair("try · ?T"),
    body: pair(
      '导入 `std.strings` 后可用 `I64.Parse` 将字符串解析为 `?I64`。解析失败时返回 `.None`。\n`try` 从 `.Some(n)` 中取出 `n`。遇到 `.None` 时，当前函数立即返回 `.None`。\n`if … is …` 只在给定模式匹配时执行分支。',
      'Import `std.strings` to use `I64.Parse`. It returns a `?I64`, with `.None` indicating a failed parse.\n`try` extracts `n` from `.Some(n)`. On `.None`, the enclosing function immediately returns `.None`.\n`if … is …` executes its branch only when the pattern matches.'
    ),
    docs: [
      guide("types-errors/propagation", "空值传播", "Propagation"),
      guide("libraries/text", "字符串处理", "String operations")
    ],
    code: `import std.strings

fun Sum(a: String, b: String) -> ?I64 {
    let x = try I64.Parse(a.Trim())
    let y = try I64.Parse(b.Trim())
    .Some(x + y)
}

pub fun Main() {
    if Sum(" 2 ", "3") is .Some(n) {
        Println("\${n}")
    }
    Println("\${Sum("2", "?") ?? -1}")
}`
  },
  {
    id: "result-try",
    chapter: errors,
    file: "result.lin",
    title: pair("结果与错误", "Results and errors"),
    topics: pair("T ! E · .Ok · .Err"),
    body: pair(
      '`T ! E` 是 `Result[T, E]` 的简写。成功时返回 `.Ok(value)`，失败时返回 `.Err(error)`。\n`match` 可以分别取出成功值和错误。这里成功值的类型是 `I64`，错误的类型是 `String`。',
      '`T ! E` is short for `Result[T, E]`. A function returns `.Ok(value)` on success and `.Err(error)` on failure.\n`match` binds the value or the error. Here the value has type `I64` and the error has type `String`.'
    ),
    docs: [
      guide("types-errors/error-handling", "结果与错误", "Results and errors"),
      guide("types-errors/propagation", "错误传播", "Error propagation")
    ],
    code: `fun Div(a: I64, b: I64) -> I64 ! String {
    if b == 0 { return .Err("division by zero") }
    .Ok(a / b)
}

pub fun Main() {
    for b in [2, 0] {
        match Div(6, b) {
            .Ok(n) => Println("\${n}")
            .Err(e) => Println(e)
        }
    }
}`
  },
  {
    id: "typed-errors",
    chapter: errors,
    file: "errors.lin",
    title: pair("错误类型与传播", "Error types and propagation"),
    topics: pair("enum · try · .Err"),
    body: pair(
      '错误类型可以是枚举。`.Negative(n)` 保留了出错的参数。\n对 `T ! E` 使用 `try` 时，`.Ok(x)` 产生 `x`，`.Err(e)` 使当前函数提前返回该错误。两个函数的错误类型必须相同。',
      'An enum can serve as the error type. `.Negative(n)` retains the offending argument.\nOn a `T ! E`, `try` extracts `x` from `.Ok(x)` or returns `.Err(e)` from the enclosing function. The two functions must have the same error type.'
    ),
    docs: [
      guide("types-errors/error-handling", "错误类型", "Error types"),
      guide("types-errors/propagation", "错误传播", "Error propagation")
    ],
    code: `enum Error { Negative(I64) }

fun Check(n: I64) -> I64 ! Error {
    if n < 0 { .Err(.Negative(n)) } else { .Ok(n) }
}

fun Double(n: I64) -> I64 ! Error {
    .Ok(2 * (try Check(n)))
}

pub fun Main() {
    match Double(-3) {
        .Ok(x) => Println("\${x}")
        .Err(.Negative(n)) => Println("negative: \${n}")
    }
}`
  },
  {
    id: "std-json",
    chapter: errors,
    file: "json.lin",
    previousIds: ["ex-stdlib"],
    title: pair("解析 JSON", "Parsing JSON"),
    topics: pair("std.json · GetInt"),
    body: pair(
      '`#"..."#` 是原始字符串，其中的双引号无需转义。\n`json.Parse` 返回 `Value ! JsonError`。解析成功后，`GetInt` 按键取整数。键不存在或值的类型不匹配时返回 `.None`。',
      '`#"..."#` delimits a raw string. Double quotes inside it need no escaping.\n`json.Parse` returns `Value ! JsonError`. After a successful parse, `GetInt` looks up an integer by key. A missing key or a type mismatch yields `.None`.'
    ),
    docs: [
      guide("libraries/json", "JSON 与序列化", "JSON and serialization"),
      guide("language-basics/text", "原始字符串", "Raw strings")
    ],
    code: `import std.json

pub fun Main() {
    let input = #"{"n":3}"#
    match json.Parse(input) {
        .Ok(v) => Println("\${v.GetInt("n") ?? 0}")
        .Err(e) => Println(e.ToString())
    }
}`
  },
  {
    id: "ex-types",
    chapter: errors,
    file: "byte.lin",
    previousIds: ["fuzz-local"],
    title: pair("整数范围检查", "Integer range check"),
    topics: pair("match · I64.Parse"),
    body: pair(
      '补全 `ParseByte`。去掉首尾空白后，解析失败时返回 `.Err("invalid")`。\n整数在 `0..=255` 内（含两端）时返回 `.Ok(n)`，超出范围时返回 `.Err("range")`。',
      'Complete `ParseByte`. Trim surrounding whitespace and return `.Err("invalid")` if parsing fails.\nReturn `.Ok(n)` for integers in the inclusive range `0..=255` and `.Err("range")` otherwise.'
    ),
    hint: pair(
      '用 `match` 区分解析成功和失败。先用守卫处理 `.Some(n)` 越界的情况。',
      'Match the result of parsing. A guard on `.Some(n)` can handle out-of-range values first.'
    ),
    docs: [
      guide("types-errors/error-handling", "结果与错误", "Results and errors"),
      guide("types-errors/patterns", "模式守卫", "Pattern guards"),
      guide("testing-diagnostics/fuzzing", "模糊测试", "Fuzz testing")
    ],
    ...exercise(
      `import std.strings

fun ParseByte(s: String) -> I64 ! String {
    .Ok(I64.Parse(s.Trim()) ?? 0) // TODO
}`,
      `import std.strings

fun ParseByte(s: String) -> I64 ! String {
    match I64.Parse(s.Trim()) {
        .Some(n) if n < 0 || n > 255 => .Err("range")
        .Some(n) => .Ok(n)
        .None => .Err("invalid")
    }
}`,
      `pub fun Main() -> I64 {
    let cases: Map[String, I64 ! String] = [
        "0": .Ok(0), " 255 ": .Ok(255), "?": .Err("invalid"),
        "-1": .Err("range"), "256": .Err("range")
    ]
    for s, want in cases {
        if ParseByte(s) != want { Println(s); return 1 }
    }
    0
}`
    )
  },

  // Generics and traits
  {
    id: "generics",
    chapter: reuse,
    file: "generic.lin",
    previousIds: ["generic-methods", "beginner-complete"],
    title: pair("泛型类型与方法", "Generic types and methods"),
    topics: pair("[T] · def[T]"),
    body: pair(
      '类型参数写在方括号中。`Cell[I64]` 将 `Cell[T]` 中的 `T` 替换为 `I64`。\n`def[T]` 中的 `T` 由接收者决定。方法还可以声明自己的类型参数，这里的 `U` 由调用者指定。',
      'Type parameters go in brackets. `Cell[I64]` substitutes `I64` for `T` in `Cell[T]`.\nIn `def[T]`, the receiver determines `T`. A method can declare additional type parameters. Here the caller supplies `U`.'
    ),
    docs: [
      guide("generics-traits/generics", "泛型", "Generics"),
      guide("generics-traits/methods", "泛型方法", "Generic methods")
    ],
    code: `struct Cell[T] { value: T }

def[T] Cell[T] {
    fun Pair[U](self, other: U) -> struct(T, U) {
        .(self.value, other)
    }
}

pub fun Main() {
    let c = Cell[I64]{ value: 1 }
    let .(x, y) = c.Pair[String]("a")
    Println("\${x}, \${y}")
}`
  },
  {
    id: "traits-impl",
    chapter: reuse,
    file: "trait.lin",
    previousIds: ["static-trait"],
    title: pair("Trait 与类型约束", "Traits and bounds"),
    topics: pair("trait · def · where"),
    body: pair(
      '`trait` 声明一组方法。`def Int: FromInt` 为 `Int` 实现 `FromInt`。`Self` 表示实现该 Trait 的类型。\n`where T: FromInt` 要求 `T` 实现 `FromInt`。没有 `self` 参数的方法通过类型调用，如 `T.From(n)`。',
      'A `trait` declares a set of methods. `def Int: FromInt` implements `FromInt` for `Int`. `Self` denotes the implementing type.\n`where T: FromInt` requires `T` to implement `FromInt`. Call a method with no `self` parameter on the type, as in `T.From(n)`.'
    ),
    docs: [
      guide("generics-traits/traits", "Trait 与约束", "Traits and bounds"),
      guide("generics-traits/methods", "静态方法", "Static methods")
    ],
    code: `trait FromInt { fun From(n: I64) -> Self }

struct Int { n: I64 }

def Int: FromInt {
    fun From(n: I64) -> Int { Int{ n: n } }
}

fun Make[T](n: I64) -> T where T: FromInt {
    T.From(n)
}

pub fun Main() {
    let x = Make[Int](3)
    Println("\${x.n}")
}`
  },
  {
    id: "conditional-impl",
    chapter: reuse,
    file: "conditional.lin",
    title: pair("条件实现", "Conditional implementations"),
    topics: pair("def[T] · where"),
    body: pair(
      '`where` 也可以限制一个 Trait 实现的适用范围。\n只有 `T` 实现了 `Value`，`Pair[T]` 才实现 `Value`。因此 `Get` 可以直接调用两个字段的 `Get()` 方法。',
      'A `where` clause can also restrict a trait implementation.\n`Pair[T]` implements `Value` only when `T` does. This lets `Get` call `Get()` on each field.'
    ),
    docs: [
      guide("generics-traits/conditional", "条件实现", "Conditional implementations")
    ],
    code: `trait Value { fun Get(self) -> I64 }

struct Int { n: I64 }
def Int: Value { fun Get(self) -> I64 { self.n } }

struct Pair[T] { a: T; b: T }
def[T] Pair[T]: Value where T: Value {
    fun Get(self) -> I64 {
        self.a.Get() + self.b.Get()
    }
}

pub fun Main() {
    let p = Pair[Int]{ a: Int{ n: 2 }; b: Int{ n: 3 } }
    Println("\${p.Get()}")
}`
  },
  {
    id: "dyn-trait",
    chapter: reuse,
    file: "dynamic.lin",
    previousIds: ["downcast"],
    title: pair("动态分派", "Dynamic dispatch"),
    topics: pair("dyn · Is[T] · Downcast[T]"),
    body: pair(
      '`dyn Value` 可以容纳不同类型的值，只要这些类型都实现了 `Value`。\n调用 `x.Get()` 时，运行时根据 `x` 的具体类型选择实现。`x.Is[Int]()` 判断这个类型是否为 `Int`。\n`Downcast[T]()` 尝试取回具体类型的引用，类型不匹配时返回 `.None`。',
      'A `dyn Value` can hold values of different types that implement `Value`.\nAt run time, the concrete type of `x` determines which `Get` method runs. `x.Is[Int]()` tests whether that type is `Int`.\n`Downcast[T]()` returns an optional reference to the concrete value. A type mismatch gives `.None`.'
    ),
    docs: [
      guide("generics-traits/dynamic", "动态分派与类型转换", "Dynamic dispatch and downcasting")
    ],
    code: `trait Value { fun Get(self) -> I64 }

struct Zero {}
struct Int { n: I64 }
def Zero: Value { fun Get(self) -> I64 { 0 } }
def Int: Value { fun Get(self) -> I64 { self.n } }

pub fun Main() {
    let xs: List[dyn Value] = [Zero{}, Int{ n: 1 }]
    for x in xs {
        Println("\${x.Get()}, \${x.Is[Int]()}")
        if x.Downcast[Int]() is .Some(p) {
            Println("Int(\${p.n})")
        }
    }
}`
  },
  {
    id: "operator-traits",
    chapter: reuse,
    file: "add.lin",
    title: pair("运算符重载", "Operator overloading"),
    topics: pair("Add · + · +="),
    body: pair(
      '为类型实现内建的 `Add` Trait，就可以用 `+` 将两个该类型的值相加。\n`a += b` 调用相同的加法实现，并将结果写回 `a`。',
      'Implement the built-in `Add` trait to define `+` for two values of a type.\n`a += b` uses the same addition method and assigns the result back to `a`.'
    ),
    docs: [
      guide("generics-traits/extensions", "运算符与派生", "Operators and derivation")
    ],
    code: `struct Vec { x: I64; y: I64 }

def Vec: Add {
    fun Add(self, other: Vec) -> Vec {
        Vec{ x: self.x + other.x; y: self.y + other.y }
    }
}

pub fun Main() {
    var a = Vec{ x: 1; y: 2 }
    let b = Vec{ x: 3; y: 4 }
    a += b
    Println("\${a.x}, \${a.y}")
}`
  },
  {
    id: "closures",
    chapter: reuse,
    file: "closure.lin",
    previousIds: ["type-alias"],
    title: pair("函数类型与闭包", "Function types and closures"),
    topics: pair("alias · =>"),
    body: pair(
      '`alias` 为已有类型声明别名。`Op` 表示接收一个 `I64` 并返回 `I64` 的函数。\n`x => x + n` 是一个闭包。它捕获外层的 `n`，在 `AddN` 返回后仍可使用该值。',
      '`alias` declares an alias for an existing type. `Op` is a function that takes an `I64` and returns an `I64`.\n`x => x + n` is a closure. It captures `n` from its enclosing function and can use that value after `AddN` returns.'
    ),
    docs: [
      guide("generics-traits/closures", "闭包与高阶函数", "Closures and higher-order functions")
    ],
    code: `alias Op = (I64) -> I64

fun AddN(n: I64) -> Op {
    x => x + n
}

pub fun Main() {
    let add = AddN(2)
    Println("\${add(3)}")
}`
  },
  {
    id: "custom-iter",
    chapter: reuse,
    file: "iterator.lin",
    title: pair("迭代器", "Iterators"),
    topics: pair("Iter[T] · Next"),
    body: pair(
      '实现 `Iter[T]` 的类型可以用于 `for ... in` 循环。\n循环每次调用 `Next`。返回 `.Some(x)` 时，循环变量绑定到 `x`。返回 `.None` 时，循环结束。',
      'A type that implements `Iter[T]` can be used in a `for ... in` loop.\nEach iteration calls `Next`. A return value of `.Some(x)` binds the loop variable to `x`. A return value of `.None` ends the loop.'
    ),
    docs: [
      guide("generics-traits/iteration", "迭代器与序列", "Iterators and sequences")
    ],
    code: `struct Countdown { n: I64 }

def Countdown: Iter[I64] {
    fun Next(var self) -> ?I64 {
        if self.n <= 0 { return .None }
        self.n -= 1
        .Some(self.n)
    }
}

pub fun Main() {
    let xs = Countdown{ n: 3 }
    for n in xs {
        Println("\${n}")
    }
}`
  },
  {
    id: "seq-pipeline",
    chapter: reuse,
    file: "sequence.lin",
    previousIds: ["ex-seq", "core-math-sort"],
    title: pair("惰性序列", "Lazy sequences"),
    topics: pair("Seq · Filter · Map · Fold"),
    body: pair(
      '`Seq()` 创建惰性序列。`Filter` 筛选元素，`Map` 变换元素，`Take` 限制数量。`Fold` 从初始值开始累积结果，此时才遍历序列。\n最后一个参数是闭包时，可以将它写在圆括号外。这里只有前两个偶数参与计算，结果是 `4 + 16`。',
      '`Seq()` creates a lazy sequence. `Filter` selects elements, `Map` transforms them and `Take` limits their number. Iteration begins when `Fold` accumulates the result from its initial value.\nA final closure argument can follow the parentheses. Only the first two even numbers contribute here, giving `4 + 16`.'
    ),
    docs: [
      guide("generics-traits/closures", "闭包", "Closures"),
      guide("generics-traits/iteration", "惰性序列", "Lazy sequences")
    ],
    code: `pub fun Main() {
    let xs = [1, 2, 3, 4, 5, 6]
    let sum = xs.Seq()
        .Filter { x => x % 2 == 0 }
        .Map { x => x * x }
        .Take(2)
        .Fold(0) { acc, x => acc + x }

    Println("\${sum}")
}`
  },
  {
    id: "ex-generics",
    chapter: reuse,
    file: "filter.lin",
    title: pair("泛型筛选", "Generic filtering"),
    topics: pair("[T] · (T) -> Bool"),
    body: pair(
      '实现 `Keep[T]`，返回由所有满足 `test(x)` 的元素组成的新列表。保留元素的相对顺序。\n没有匹配的元素时返回空列表。',
      'Implement `Keep[T]` to return a new list of all elements for which `test(x)` is true. Preserve their relative order.\nReturn an empty list if no element matches.'
    ),
    hint: pair(
      '遍历 `xs`，当 `test(x)` 为真时调用 `out.Push(x)`。',
      'Loop over `xs` and call `out.Push(x)` when `test(x)` is true.'
    ),
    docs: [
      guide("generics-traits/generics", "泛型", "Generics"),
      guide("generics-traits/closures", "闭包", "Closures")
    ],
    ...exercise(
      `fun Keep[T](xs: Slice[T], test: (T) -> Bool) -> List[T] {
    let out: List[T] = []
    // TODO
    out
}`,
      `fun Keep[T](xs: Slice[T], test: (T) -> Bool) -> List[T] {
    let out: List[T] = []
    for x in xs {
        if test(x) { out.Push(x) }
    }
    out
}`,
      `pub fun Main() -> I64 {
    let a = Keep[I64]([2, -1, 1]) { x => x > 0 }
    let b = Keep[String](["", "a"]) { s => s != "" }
    let c = Keep[I64]([1]) { x => x < 0 }
    let ints = a.Len() == 2 && a[0] == 2 && a[1] == 1
    let strs = b.Len() == 1 && b[0] == "a"
    let empty = c.Len() == 0
    Println("I64: \${ints}, String: \${strs}, []: \${empty}")
    if ints && strs && empty { 0 } else { 1 }
}`
    )
  },

  // Memory and tooling
  {
    id: "std-serde",
    chapter: explore,
    file: "derive.lin",
    previousIds: ["derive", "custom-attributes"],
    title: pair("派生与序列化", "Derivation and serialization"),
    topics: pair("@Derive · json.Encode"),
    body: pair(
      '`@Derive(.Ord)` 让编译器按字段声明顺序生成比较方法。`major` 相等时才比较 `minor`。\n`json.Encode` 将整数列表编码为 JSON。要直接编解码结构体，可以用 `@serde.Serializable` 生成相应实现。',
      '`@Derive(.Ord)` generates comparisons in field declaration order. The comparison reaches `minor` only if both `major` fields are equal.\n`json.Encode` encodes the integer list as JSON. To encode and decode a struct directly, use `@serde.Serializable` to generate the implementations.'
    ),
    docs: [
      guide("compile-time/attributes", "内置注解", "Built-in attributes"),
      guide("libraries/json", "JSON 与 Serde", "JSON and Serde"),
      guide("compile-time/custom", "自定义注解", "Custom attributes")
    ],
    code: `import std.json

@Derive(.Ord)
struct Version { major: I64; minor: I64 }

pub fun Main() {
    let a = Version{ major: 1; minor: 2 }
    let b = Version{ major: 1; minor: 3 }
    let v = if a < b { b } else { a }

    match json.Encode([v.major, v.minor]) {
        .Ok(s) => Println(s)
        .Err(e) => Println(e.ToString())
    }
}`
  },
  {
    id: "value-vs-box",
    chapter: explore,
    file: "box.lin",
    title: pair("值与引用", "Values and references"),
    topics: pair("box · ^T"),
    body: pair(
      '给结构体变量赋值时会复制结构体的值。修改 `b.x` 不影响 `a.x`。\n`box` 在托管堆上创建对象，返回类型为 `^T` 的引用。复制引用后，`p` 和 `q` 仍指向同一个对象。',
      'Assigning a struct copies its value. Changing `b.x` leaves `a.x` unchanged.\n`box` creates an object on the managed heap and returns a reference of type `^T`. Copying the reference leaves `p` and `q` pointing to the same object.'
    ),
    docs: [
      guide("types-errors/value-vs-box", "值与引用", "Values and references"),
      guide("unsafe-ffi-nogc/memory", "内存管理", "Memory management")
    ],
    code: `struct Point { x: I64 }

pub fun Main() {
    let a = Point{ x: 1 }
    var b = a
    b.x = 2
    Println("\${a.x}, \${b.x}")

    let p: ^Point = box Point{ x: 1 }
    let q = p
    q.x = 2
    Println("\${p.x}, \${q.x}")
}`
  },
  {
    id: "unsafe-alloc",
    chapter: explore,
    file: "pointer.lin",
    title: pair("裸指针与手动分配", "Raw pointers and allocation"),
    topics: pair("unsafe · *T · core.alloc"),
    body: pair(
      '`alloc.Alloc[I64](2)` 为两个 `I64` 分配非托管内存，返回裸指针 `*I64`。\n裸指针不记录长度。在 `unsafe` 块内，调用者负责保证下标有效。这里可用的下标为 `0` 和 `1`。\n`defer` 在函数退出时释放这段内存。',
      '`alloc.Alloc[I64](2)` allocates unmanaged storage for two `I64` values and returns a raw pointer of type `*I64`.\nA raw pointer carries no length. In an `unsafe` block, the caller must use valid indices. Here they are `0` and `1`.\n`defer` releases the storage when the function exits.'
    ),
    docs: [
      guide("unsafe-ffi-nogc/unsafe-pointers", "裸指针与分配器", "Raw pointers and allocators"),
      guide("unsafe-ffi-nogc/memory", "资源生命周期", "Resource lifetimes")
    ],
    code: `import core.alloc

pub fun Main() {
    unsafe {
        let p = alloc.Alloc[I64](2)
        defer alloc.Free(p)

        p[0] = 2
        p[1] = 3
        Println("\${p[0] + p[1]}")
    }
}`
  },
  {
    id: "nogc",
    chapter: explore,
    file: "nogc.lin",
    previousIds: ["ex-runs"],
    title: pair("托管分配限制", "Restricting GC allocations"),
    topics: pair("@NoGc · Slice[U8]"),
    body: pair(
      '编译器禁止 `@NoGc` 函数在托管堆上分配内存，也会检查它调用的函数。显式的非托管分配仍然允许。\n`b"LIN"` 是字节串。`_` 让编译器推断数组长度。`Sum` 通过切片读取这些字节，无需复制。',
      'The compiler rejects managed heap allocations in a `@NoGc` function and checks the functions it calls. Explicit unmanaged allocations are still allowed.\n`b"LIN"` is a byte string. The `_` lets the compiler infer the array length. `Sum` reads the bytes through a slice without copying them.'
    ),
    docs: [
      guide("unsafe-ffi-nogc/nogc-core", "@NoGc 与无运行时构建", "@NoGc and bare builds"),
      guide("language-basics/text", "字节串", "Byte strings")
    ],
    code: `@NoGc
fun Sum(xs: Slice[U8]) -> I64 {
    var n = 0
    for x in xs {
        n += x as I64
    }
    n
}

pub fun Main() {
    let a: Array[U8, _] = b"LIN"
    Println("\${Sum(a.AsSlice())}")
}`
  },
  {
    id: "intrinsics",
    chapter: explore,
    file: "layout.lin",
    previousIds: ["ffi-bare-local"],
    title: pair("内存布局", "Memory layout"),
    topics: pair("@ReprC · SizeOf · AlignOf"),
    body: pair(
      '`@ReprC` 采用目标平台的 C 结构体布局。`SizeOf`、`AlignOf` 和 `OffsetOf` 分别返回大小、对齐要求和字段偏移量，单位都是字节。\n在浏览器目标上，`b` 的偏移量为 4。`a` 之后有 3 个填充字节，结构体共占 8 字节。',
      '`@ReprC` uses the target’s C struct layout. `SizeOf`, `AlignOf` and `OffsetOf` return the size, alignment and field offset in bytes.\nOn the browser target, `b` starts at offset 4. Three padding bytes follow `a`, bringing the struct size to 8 bytes.'
    ),
    docs: [
      guide("unsafe-ffi-nogc/layout", "内存布局", "Memory layout"),
      guide("unsafe-ffi-nogc/c-ffi", "C 接口", "C interop")
    ],
    code: `@ReprC
struct Pair {
    a: U8
    b: U32
}

pub fun Main() {
    Println("\${SizeOf[Pair]()}")
    Println("\${AlignOf[Pair]()}")
    Println("\${OffsetOf[Pair]("b")}")
}`
  },
  {
    id: "build-params",
    chapter: explore,
    file: "params.lin",
    previousIds: ["fs-local", "embed-resource"],
    title: pair("构建参数与嵌入文件", "Build parameters and embedded files"),
    topics: pair("@BuildParam · @Embed"),
    body: pair(
      '`@BuildParam` 将常量绑定到构建参数。默认值为 `3`。在本地运行 `lin run params.lin -P limit=7` 可以覆盖它。\n`@Embed` 在编译时读入文件。指定 `optional: true` 后，文件缺失时 `DATA` 为空字符串。',
      '`@BuildParam` binds a constant to a build parameter. The default here is `3`. Run `lin run params.lin -P limit=7` locally to override it.\n`@Embed` reads a file at compile time. With `optional: true`, `DATA` is an empty string if the file is missing.'
    ),
    docs: [
      guide("compile-time/params", "构建参数", "Build parameters"),
      guide("compile-time/embed", "资源嵌入", "Embedded resources"),
      guide("libraries/files", "文件与路径", "Files and paths")
    ],
    code: `@BuildParam("limit")
const LIMIT: I64 = 3

@Embed("data.txt", optional: true)
const DATA: String

pub fun Main() {
    Println("\${LIMIT}, \${DATA.Len()}")
}`
  },
  {
    id: "when-target",
    chapter: explore,
    file: "task.lin",
    previousIds: ["tasks-local", "concurrency-local"],
    title: pair("条件编译与并发", "Conditional compilation and tasks"),
    topics: pair("@When · spawn · Channel"),
    body: pair(
      '`@When` 在编译时选择声明。浏览器目标不支持线程，使用第二个 `Double`。\n在线程可用的目标上，`spawn` 启动任务，`Join()` 等待它结束。`ch <- x` 发送值，`<-ch` 接收可选值。\n通道能缓存一个值，因此任务可以在接收前完成发送。',
      '`@When` selects declarations at compile time. The browser target has no threads and uses the second `Double`.\nOn threaded targets, `spawn` starts a task and `Join()` waits for it. `ch <- x` sends a value and `<-ch` receives an optional value.\nThe channel buffers one value, so the send can finish before the receive.'
    ),
    docs: [
      guide("compile-time/when", "条件编译", "Conditional compilation"),
      guide("concurrency/tasks", "任务", "Tasks"),
      guide("concurrency/go-channels", "通道", "Channels")
    ],
    code: `@When(BuildTarget.HAS_THREADS)
fun Double(n: I64) -> I64 {
    let ch = Channel[I64].New(1)
    let task = spawn { _ = ch <- (n * 2) }
    _ = task.Join()
    (<-ch) ?? 0
}

@When(!BuildTarget.HAS_THREADS)
fun Double(n: I64) -> I64 { n * 2 }

pub fun Main() {
    Println("threads = \${BuildTarget.HAS_THREADS}")
    Println("\${Double(21)}")
}`
  },
  {
    id: "audit-contracts",
    chapter: explore,
    file: "audit.lin",
    previousIds: ["suppress-attrs"],
    title: pair("调用图审计", "Call graph audits"),
    topics: pair("core.audit · lin audit"),
    body: pair(
      '`lin audit` 沿调用图检查函数上的约束。`NoAlloc` 禁止托管和非托管堆分配，`NoBlocking` 禁止阻塞操作。\n`NoUnsafe` 默认检查当前函数。`transitive: true` 还会检查 `core` 和 `std` 之外的被调函数。\n浏览器只运行示例。本地可运行 `lin audit`，无需 `.lins` 文件。',
      '`lin audit` checks function annotations along the call graph. `NoAlloc` rules out both managed and unmanaged heap allocations. `NoBlocking` rules out blocking operations.\n`NoUnsafe` checks the annotated function. With `transitive: true` it also checks callees outside `core` and `std`.\nThe browser runs the example. Run `lin audit` locally. No `.lins` file is required.'
    ),
    docs: [
      guide("tooling/audit", "审计规则", "Audit rules"),
      guide("ai-tools/workflow", "AI 工具", "AI tools")
    ],
    code: `import core.audit

fun Twice(x: I64) -> I64 { x * 2 }

@audit.NoUnsafe(transitive: true)
@audit.NoBlocking
@audit.NoAlloc
fun TwicePlus(a: I64, b: I64) -> I64 {
    Twice(a) + b
}

pub fun Main() {
    Println("\${TwicePlus(2, 3)}")
}`
  },
  {
    id: "ex-contract",
    chapter: explore,
    file: "progress.lin",
    previousIds: ["property-local"],
    title: pair("边界值与反例", "Bounds and counterexamples"),
    topics: pair("lin spec · lin mcp"),
    body: pair(
      '修正 `Percent`，使负数返回 `0`，大于 `100` 的数返回 `100`，其余值保持不变。\n这里运行固定用例。如果项目提供了 `.lins` 规约，`lin spec verify` 可在本地生成测试。AI 助手可通过 `lin mcp` 获取反例。',
      'Fix `Percent` to return `0` for negative inputs and `100` for inputs above `100`. Leave all other values unchanged.\nThis exercise runs fixed cases. Locally, `lin spec verify` can generate tests from an optional `.lins` specification. AI assistants can retrieve counterexamples through `lin mcp`.'
    ),
    hint: pair(
      '检查 `Percent(-50)` 的返回值。',
      'Check the return value of `Percent(-50)`.'
    ),
    docs: [
      guide("ai-tools/contract", "可选规约", "Optional specifications"),
      guide("ai-tools/verify", "反例验证", "Verification"),
      guide("ai-tools/mcp", "MCP")
    ],
    ...exercise(
      original,
      corrected,
      `pub fun Main() -> I64 {
    for x in [42, 120, -50, 0, 100] {
        let y = Percent(x)
        Println("Percent(\${x}) = \${y}")
        if y < 0 || y > 100 { return 1 }
        if x >= 0 && x <= 100 && x != y { return 1 }
        if x < 0 && y != 0 { return 1 }
        if x > 100 && y != 100 { return 1 }
    }
    0
}`
    )
  },
  {
    id: "complete",
    previousIds: ["advanced-complete"],
    milestone: true,
    title: pair("课程概览", "Tour summary")
  }
];

export const curriculum = lessons.filter(lesson => !lesson.milestone);
export const chapters = [...new Set(curriculum.map(lesson => lesson.chapter))];
