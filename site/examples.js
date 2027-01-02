import { compareCounter } from "./lin-spec/counter.js";
import { compareProgress } from "./contract-example.js";

// Keep source and the suggested edit together. Both run in the same Playground.
export const examples = [
  {
    id: "shapes", icon: "match", hint: "enum · match",
    name: ["模式匹配", "Pattern matching"],
    guide: "types-errors/enums-match",
    description: [
      "<code>match</code> 按枚举变体选择分支，同时取出关联值。编译器检查每个变体是否都已覆盖。",
      "<code>match</code> selects a branch and binds the values it carries. The compiler checks that all variants are covered."
    ],
    change: { from: ".Rect(6, 7)", to: ".Square(5)", label: ["改用 <code>.Square(5)</code>", "Try <code>.Square(5)</code>"] },
    code: `enum Shape {
    Square(I64)
    Rect(I64, I64)
}

fun Area(s: Shape) -> I64 {
    match s {
        .Square(a) => a * a
        .Rect(w, h) => w * h
    }
}

pub fun Main() {
    let shape: Shape = .Rect(6, 7)
    Println("area = \${Area(shape)}")
}`
  },
  {
    id: "errors", icon: "fail", hint: "Result · try",
    name: ["错误处理", "Error handling"],
    guide: "types-errors/propagation",
    description: [
      "<code>I64 ! String</code> 表示整数结果或字符串错误。<code>try</code> 取出成功值，遇到错误则提前返回。",
      "<code>I64 ! String</code> holds a value or an error. <code>try</code> unwraps success and returns early on error."
    ],
    change: { from: "Quarter(21)", to: "Quarter(84)", label: ["试试 <code>Quarter(84)</code>", "Try <code>Quarter(84)</code>"] },
    code: `fun Half(n: I64) -> I64 ! String {
    if n % 2 != 0 { return .Err("odd") }
    .Ok(n / 2)
}

fun Quarter(n: I64) -> I64 ! String {
    let half = try Half(n)
    Half(half)
}

pub fun Main() {
    match Quarter(21) {
        .Ok(n) => Println("result = \${n}")
        .Err(e) => Println(e)
    }
}`
  },
  {
    id: "generic", icon: "generic", hint: "where",
    name: ["泛型与 Trait", "Generics and traits"],
    guide: "generics-traits/generics",
    description: [
      "<code>where T: Ord</code> 要求类型 <code>T</code> 支持排序。同一个 <code>Max</code> 函数可以比较整数和字符串。",
      "<code>where T: Ord</code> requires an ordered type. The same <code>Max</code> works on numbers and strings."
    ],
    change: { from: "Max(17, 42)", to: "Max(64, 42)", label: ["比较 64 和 42", "Compare 64 and 42"] },
    code: `fun Max[T](a: T, b: T) -> T where T: Ord {
    if a > b { a } else { b }
}

pub fun Main() {
    Println(Max(17, 42))
    Println(Max("Lin", "Web"))
}`
  },
  {
    id: "tasks", icon: "fork", hint: "spawn · Join",
    name: ["轻量并发", "Lightweight tasks"],
    guide: "concurrency/tasks",
    description: [
      "<code>spawn</code> 启动任务，<code>Join()</code> 等待结果。浏览器版通过 <code>@When</code> 选择顺序执行的分支。",
      "<code>spawn</code> starts a task and <code>Join()</code> waits for its result. On this browser target <code>@When</code> selects the sequential path."
    ],
    change: { from: "Square(4)", to: "Square(5)", label: ["把 4 改成 5", "Change 4 to 5"] },
    code: `fun Square(n: I64) -> I64 { n * n }

@When(BuildTarget.HAS_THREADS)
fun Sum() -> I64 {
    let a = spawn Square(3)
    let b = spawn Square(4)
    a.Join() + b.Join()
}

@When(!BuildTarget.HAS_THREADS)
fun Sum() -> I64 { Square(3) + Square(4) }

pub fun Main() {
    Println("sum = \${Sum()}")
}`
  },
  {
    id: "serde", icon: "derive", hint: "@serde",
    name: ["编译期派生", "Compile-time derivation"],
    guide: "libraries/json",
    description: [
      "<code>@serde.Serializable</code> 在编译期生成编解码实现。<code>json.Encode</code> 可以直接处理结构体。",
      "<code>@serde.Serializable</code> generates codecs at compile time. Pass a struct directly to <code>json.Encode</code>."
    ],
    change: { from: "x: 3; y: 4", to: "x: 8; y: 5", label: ["换成点 (8, 5)", "Try point (8, 5)"] },
    code: `import std.json
import std.serde

@serde.Serializable
struct Point {
    pub x: I64
    pub y: I64
}

pub fun Main() {
    let p = Point{ x: 3; y: 4 }
    match json.Encode(p) {
        .Ok(text) => Println(text)
        .Err(e) => Println(e.ToString())
    }
}`
  },
  {
    id: "option", icon: "code", hint: "is · ??",
    name: ["可选值与 is", "Options and is"],
    guide: "types-errors/patterns",
    description: [
      "<code>is</code> 匹配成功后，绑定的值可以在当前分支中使用。<code>??</code> 为缺失值提供默认值。",
      "<code>is</code> binds a value on a successful match. <code>??</code> supplies a default for a missing value."
    ],
    change: { from: "Double(\"Lin\")", to: "Double(\"8\")", label: ["换成字符串 \"8\"", "Try the string \"8\""] },
    code: `import std.strings

fun Double(s: String) -> ?I64 {
    if I64.Parse(s) is .Some(n) {
        return .Some(n * 2)
    }
    .None
}

pub fun Main() {
    Println(Double("21") ?? 0)
    Println(Double("Lin") ?? 0)
}`
  },
  {
    id: "hello", icon: "terminal", hint: "Println",
    name: ["Hello, Lin!", "Hello, Lin!"],
    guide: "getting-started/hello-world",
    description: [
      "<code>let</code> 声明不可变绑定。字符串插值将表达式的值写入字符串。",
      "<code>let</code> declares an immutable binding. String interpolation inserts the value of an expression."
    ],
    change: { from: "\"Lin\"", to: "\"World\"", label: ["改成 \"World\"", "Try \"World\""] },
    code: `pub fun Main() -> I64 {
    let name = "Lin"
    Println("Hello, \${name}!")
    0
}`
  },
  {
    id: "structs", icon: "package", hint: "struct",
    name: ["结构体与函数", "Structs and functions"],
    guide: "types-errors/structs-methods",
    description: [
      "结构体的字段可以声明默认值。构造时只需提供其余字段。",
      "A field may have a default value. Supply only the other fields when constructing the struct."
    ],
    change: { from: "\"Lin\"", to: "\"World\"", label: ["换一个名字", "Change the name"] },
    code: `struct User {
    pub name: String
    pub score: I64 = 100
}

fun Greet(u: User) -> String {
    "Hello, \${u.name}! score = \${u.score}"
}

pub fun Main() -> I64 {
    let u = User{ name: "Lin" }
    Println(Greet(u))
    0
}`
  },
  {
    id: "collections", icon: "layers", hint: "std.json",
    name: ["集合与 JSON", "Collections and JSON"],
    guide: "language-basics/collections",
    description: [
      "使用列表与映射处理数据，再用标准库解析 JSON、拆分字符串和拼接路径。",
      "Work with lists and maps, then parse JSON, split strings and join paths with the standard library."
    ],
    change: { from: "[10, 20, 30, 40]", to: "[10, 20, 30]", label: ["去掉末项 40", "Remove the last item"] },
    code: `import std.strings
import std.json
import std.path

pub fun Main() -> I64 {
    let nums = [10, 20, 30, 40]
    var sum = 0
    for x in nums { sum += x }
    let scores = ["lin": 100, "wasm": 99]
    let score = scores.GetOr("lin", 0)
    let words = "hello,lin,wasm".Split(",")
    let joined = String.Join(words.AsSlice(), " | ").ToAsciiUpper()
    let lang = match json.Parse("{\\"lang\\":\\"Lin\\"}") {
        .Ok(jv) => jv.GetStr("lang") ?? "?"
        .Err(e) => e.ToString()
    }
    let p = path.Path.New("src/app").Join("main.lin").ToString()
    Println("sum=\${sum}, lin=\${score}")
    Println("strings: \${joined}")
    Println("json: \${lang} | path: \${p}")
    0
}`
  },
  {
    id: "box", icon: "layers", hint: "box",
    name: ["递归与 box", "Recursion and box"],
    guide: "types-errors/value-vs-box",
    description: [
      "<code>box</code> 创建托管引用。用 <code>?^Node</code> 表示可选的后继节点。",
      "<code>box</code> creates a managed reference. A <code>?^Node</code> can hold the next node or be empty."
    ],
    change: { from: "Fib(12)", to: "Fib(10)", label: ["试试 <code>Fib(10)</code>", "Try <code>Fib(10)</code>"] },
    code: `struct Node {
    pub val: I64
    pub next: ?^Node
}

fun Fib(n: I64) -> I64 {
    if n <= 1 { n } else { Fib(n - 1) + Fib(n - 2) }
}

pub fun Main() -> I64 {
    let tail = box Node{ val: 20; next: .None }
    let head = box Node{ val: 22; next: .Some(tail) }
    let rest = if head.next is .Some(n) { n.val } else { 0 }
    Println("Fib(12) = \${Fib(12)}")
    Println("Sum = \${head.val + rest}")
    0
}`
  },
  {
    id: "platform", icon: "code", hint: "@When",
    name: ["条件编译", "Conditional builds"],
    guide: "compile-time/when",
    description: [
      "<code>@When</code> 按编译目标选择声明。浏览器中的程序运行在 <code>wasm32-wasi</code> 目标上。",
      "<code>@When</code> selects a declaration for the target. The browser program runs on <code>wasm32-wasi</code>."
    ],
    code: `@When(BuildTarget.OS == .Wasi)
fun Platform() -> String { "wasm32-wasi" }

@When(BuildTarget.OS != .Wasi)
fun Platform() -> String { "other" }

pub fun Main() -> I64 {
    Println("Target: " + Platform())
    0
}`
  },
  {
    id: "counter", icon: "shield", hint: "Lin Spec",
    name: ["计数器边界", "Counter bounds"],
    guide: "lin-spec/l3",
    description: [
      "比较两版计数器在 255 处的行为。浏览器执行实现代码，规约和验证结果见手册。",
      "Compare both implementations at 255. The browser runs the code. The handbook explains the specification and verification results."
    ],
    change: { from: "x: U8 = 255", to: "x: U8 = 254", label: ["改用输入 254", "Try 254"] },
    code: compareCounter
  },
  {
    id: "progress", icon: "shield", hint: "Lin Spec · L2",
    name: ["进度条边界", "Progress bounds"],
    guide: "ai-tools/verify",
    description: [
      "对比两个 <code>Percent</code> 函数如何处理负数与大于 100 的值。",
      "Compare the two <code>Percent</code> functions on negative inputs and values above 100."
    ],
    code: compareProgress
  }
];

export function variant(example) {
  return example.change ? example.code.replaceAll(example.change.from, example.change.to) : null;
}
