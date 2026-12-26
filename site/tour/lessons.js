// Interactive Tour of Lin curriculum — split into Beginner (初级篇) and Advanced (高级篇).
// Every runnable lesson and exercise solution is smoke-tested against site/lin-compiler.wasm + site/vfs.json.

export const tracks = {
  beginner: {
    zh: "初级篇",
    en: "Beginner",
    descZh: "变量、流程控制、集合、结构体、枚举与显式错误处理",
    descEn: "Variables, control flow, collections, structs, enums & error handling"
  },
  advanced: {
    zh: "高级篇",
    en: "Advanced",
    descZh: "泛型、Trait、闭包、惰性序列、编译期特性、标准库与系统级编程",
    descEn: "Generics, traits, closures, lazy sequences, compile-time features, stdlib & systems"
  }
};

export const lessons = [
  // ============================================================
  // 初级篇 · 1. 起步与基础
  // ============================================================
  {
    id: "hello",
    level: "beginner",
    chapter: { zh: "1. 起步与基础", en: "1. Getting Started" },
    file: "hello.lin",
    title: { zh: "你好，Lin！", en: "Hello, Lin!" },
    body: {
      zh: `<p>欢迎来到 <strong>Lin 互动教程</strong>。左侧是简短讲解，右侧是可编辑的 Lin 源码——你可以随时修改代码，点击「运行」或按 <code>Ctrl+Enter</code> 在浏览器本地用 WebAssembly 编译执行。</p>
<p>每个可执行程序的入口都是 <code>pub fun Main() -> I64</code>，返回 <code>0</code> 表示正常退出。<code>Println</code> 接受一个 <code>String</code> 参数并自动换行。</p>
<p>试着把 <code>"Lin"</code> 改成你的名字再运行一次！</p>`,
      en: `<p>Welcome to the <strong>Tour of Lin</strong>. Edit the code on the right and click Run (or press <code>Ctrl+Enter</code>) to compile and execute locally in your browser via WebAssembly.</p>
<p>Every executable starts at <code>pub fun Main() -> I64</code>, returning <code>0</code> on success. <code>Println</code> accepts a <code>String</code> and prints it with a newline.</p>`
    },
    tip: {
      zh: "在编辑器中按住 <code>Ctrl</code>（macOS 为 <code>⌘</code>）并点击任意符号，可以查看声明与直达 API 源码；按 <code>Ctrl+Space</code> 触发补全。",
      en: "Hold <code>Ctrl</code> (<code>⌘</code> on macOS) and click any symbol to inspect its definition and jump to source. Press <code>Ctrl+Space</code> for autocomplete."
    },
    docs: [["使用手册", "guide/index.html#getting-started/hello-world"]],
    code: `pub fun Main() -> I64 {
    let name = "Lin"
    Println("Hello, \${name}!")
    0
}`
  },
  {
    id: "variables",
    level: "beginner",
    chapter: { zh: "1. 起步与基础", en: "1. Getting Started" },
    file: "variables.lin",
    title: { zh: "变量与常量", en: "Variables & Constants" },
    body: {
      zh: `<p>Lin 区分三种绑定：</p>
<ul>
<li><code>let</code>：不可变绑定（默认推荐），赋值后不能再修改；</li>
<li><code>var</code>：可变绑定，适合计数器和状态更新；</li>
<li><code>const</code>：编译期常量，必须带类型注解。</li>
</ul>
<p>Lin 支持类型推导，通常无需重复写出类型，也可以用 <code>: Type</code> 显式标注。</p>`,
      en: `<p>Lin has three binding forms:</p>
<ul>
<li><code>let</code>: immutable binding (preferred by default);</li>
<li><code>var</code>: mutable binding for counters and updates;</li>
<li><code>const</code>: compile-time constant with an explicit type.</li>
</ul>
<p>Types are inferred automatically, or annotated explicitly with <code>: Type</code>.</p>`
    },
    docs: [["语言基础", "guide/index.html#language-basics/bindings"]],
    code: `const APP_NAME: String = "Lin Tour"

pub fun Main() -> I64 {
    let greeting = "Welcome"
    var count: I64 = 1
    count += 2
    Println("\${greeting} to \${APP_NAME}! step=\${count}")
    0
}`
  },
  {
    id: "scalars",
    level: "beginner",
    chapter: { zh: "1. 起步与基础", en: "1. Getting Started" },
    file: "scalars.lin",
    title: { zh: "标量类型与显式转换", en: "Scalars & Explicit Casts" },
    body: {
      zh: `<p>Lin 提供定宽整数（<code>I8..I128</code>、<code>U8..U128</code>、<code>ISize</code>/<code>USize</code>）、浮点（<code>F16</code>/<code>F32</code>/<code>F64</code>）、布尔 <code>Bool</code> 和 Unicode 标量 <code>Char</code>。</p>
<p>数值字面量支持类型后缀（如 <code>42i32</code>、<code>255u8</code>、<code>3.5f32</code>），以及字节字面量 <code>b'A'</code>。<strong>Lin 不会做隐式数值转换</strong>，混用时用 <code>as</code> 显式写出。</p>`,
      en: `<p>Lin provides fixed-width integers (<code>I8..I128</code>, <code>U8..U128</code>, <code>ISize</code>/<code>USize</code>), floats (<code>F16</code>/<code>F32</code>/<code>F64</code>), <code>Bool</code>, and <code>Char</code>.</p>
<p>Literals accept type suffixes (<code>42i32</code>, <code>255u8</code>, <code>3.5f32</code>) and byte literals (<code>b'A'</code>). <strong>Lin never performs implicit numeric conversions</strong> — use <code>as</code> explicitly.</p>`
    },
    code: `pub fun Main() -> I64 {
    let apples: I64 = 5
    let price: F64 = 1.5
    let total: F64 = (apples as F64) * price
    let byteVal: U8 = b'A'
    let ok: Bool = total > 7.0
    Println("total=\${total}, byte=\${byteVal}, ok=\${ok}")
    0
}`
  },
  {
    id: "strings",
    level: "beginner",
    chapter: { zh: "1. 起步与基础", en: "1. Getting Started" },
    file: "strings.lin",
    title: { zh: "字符串插值与原始字符串", en: "Strings & Interpolation" },
    body: {
      zh: `<p><code>String</code> 是不可变的 UTF-8 字符串，内置在 <code>core.prelude</code> 中。普通双引号字符串支持 <code>\${expr}</code> 表达式插值。</p>
<p>在定界符两侧对称加上 <code>N</code> 个 <code>#</code>（如 <code>#"..."#</code>）即构成扩展分隔字符串：单独的 <code>"</code>、<code>\\</code> 与 <code>\${...}</code> 都会按字面保留，<strong>只有在匹配 <code>$#&#123;expr&#125;</code> 时才会触发插值</strong>（两个 <code>#</code> 时则为 <code>$##&#123;expr&#125;</code>）。</p>
<p>循环或大量拼接字符串时推荐使用 <code>StringBuilder</code>。</p>`,
      en: `<p><code>String</code> is an immutable UTF-8 string built into <code>core.prelude</code>. Double-quoted strings support <code>\${expr}</code> interpolation.</p>
<p>Wrap a string with <code>N</code> symmetric <code>#</code> delimiters (such as <code>#"..."#</code>) so quotes, backslashes, and bare <code>\${...}</code> stay literal, while <strong><code>$#&#123;expr&#125;</code> triggers interpolation</strong> (or <code>$##&#123;expr&#125;</code> with two hashes).</p>
<p>Use <code>StringBuilder</code> for efficient incremental concatenation.</p>`
    },
    docs: [["core.prelude::String", "docs/core.prelude.String.html"]],
    code: `pub fun Main() -> I64 {
    let lang = "Lin"
    let msg = "Hello, \${lang} (\${lang.Len()} bytes)"
    let path = #"C:\\tools\\lin — literal \${lang}"#
    let json = #"{"lang":"$#{lang}","len":$#{lang.Len()}}"#

    let sb = StringBuilder.New()
    sb.Append("built: ")
    sb.Append(lang)
    sb.Append("!")

    Println(msg)
    Println("path: " + path)
    Println("json: " + json)
    Println(sb.Build())
    0
}`
  },

  // ============================================================
  // 初级篇 · 2. 流程控制
  // ============================================================
  {
    id: "if-expr",
    level: "beginner",
    chapter: { zh: "2. 流程控制", en: "2. Control Flow" },
    file: "if_expr.lin",
    title: { zh: "if / else 是表达式", en: "if / else as Expressions" },
    body: {
      zh: `<p>Lin 中的 <code>if / else</code> 不需要圆括号包围条件，大括号始终必需。更重要的是，<strong><code>if / else</code> 本身是表达式</strong>，可以直接返回值赋给变量或作为函数返回值。</p>
<p>如果最后一个语句没有分号，块的值就是该表达式的值。</p>`,
      en: `<p>Conditions in <code>if / else</code> need no parentheses, while braces are always required. <strong><code>if / else</code> is an expression</strong> that produces a value directly.</p>`
    },
    code: `fun Grade(score: I64) -> String {
    if score >= 90 {
        "A"
    } else if score >= 80 {
        "B"
    } else {
        "C"
    }
}

pub fun Main() -> I64 {
    let score = 86
    let status = if score >= 60 { "pass" } else { "retry" }
    Println("score=\${score}, grade=\${Grade(score)}, status=\${status}")
    0
}`
  },
  {
    id: "for-loops",
    level: "beginner",
    chapter: { zh: "2. 流程控制", en: "2. Control Flow" },
    file: "for_loops.lin",
    title: { zh: "统一的 for 循环", en: "Unified for Loops" },
    body: {
      zh: `<p>Lin 只有 <code>for</code> 这一种循环关键字，统一替代了 <code>while</code> 与传统 <code>for</code>：</p>
<ul>
<li><code>for cond { ... }</code>：条件循环；</li>
<li><code>for { ... }</code>：无限循环（配合 <code>break</code> / <code>continue</code>）；</li>
<li><code>for x in list { ... }</code>：遍历集合。</li>
</ul>`,
      en: `<p>Lin uses a single <code>for</code> keyword for all loops:</p>
<ul>
<li><code>for cond { ... }</code>: conditional loop;</li>
<li><code>for { ... }</code>: infinite loop with <code>break</code> / <code>continue</code>;</li>
<li><code>for x in list { ... }</code>: iterating over collections.</li>
</ul>`
    },
    code: `pub fun Main() -> I64 {
    var i = 0
    var sum = 0
    for i < 5 {
        i += 1
        if i == 3 {
            continue
        }
        sum += i
    }
    Println("sum (skip 3) = \${sum}")

    for n in [10, 20, 30] {
        Println("item: \${n}")
    }
    0
}`
  },
  {
    id: "labeled-loops",
    level: "beginner",
    chapter: { zh: "2. 流程控制", en: "2. Control Flow" },
    file: "labeled_loops.lin",
    title: { zh: "Enumerate、for let 与标签", en: "Enumerate, for let & Labels" },
    body: {
      zh: `<p>除了基础循环，<code>for</code> 还支持三种常用写法：</p>
<ul>
<li><code>for p in xs.Enumerate()</code>：遍历切片/列表时同时拿到下标与元素（双变量 <code>for k, v in</code> 用于 <code>Map</code>）；</li>
<li><code>for let .Some(v) = next()</code>：只要模式匹配成功就持续循环；</li>
<li><code>outer: for ... { break outer }</code>：标签跳出多层循环（<strong>不加</strong>单引号）。</li>
</ul>`,
      en: `<p><code>for</code> supports three extra idiomatic forms:</p>
<ul>
<li><code>for p in xs.Enumerate()</code>: iterate with index and value (two-variable <code>for k, v in</code> is for <code>Map</code>);</li>
<li><code>for let .Some(v) = expr</code>: loop while a pattern matches;</li>
<li><code>outer: for ... { break outer }</code>: labeled break/continue (no leading quote).</li>
</ul>`
    },
    code: `fun NextTick(var n: I64) -> ?I64 {
    if n <= 0 {
        return .None
    }
    n -= 1
    .Some(n)
}

pub fun Main() -> I64 {
    let langs = ["lin", "wasm", "native"]
    for pair in langs.Enumerate() {
        Println("#\${pair.0}: \${pair.1}")
    }

    var found = -1
    outer: for r in [0, 1, 2] {
        for c in [0, 1, 2] {
            if r * 3 + c == 4 {
                found = r * 10 + c
                break outer
            }
        }
    }
    Println("found at \${found}")

    var n = 3
    for let .Some(x) = NextTick(var n) {
        Println("tick \${x}")
    }
    0
}`
  },
  {
    id: "match-basics",
    level: "beginner",
    chapter: { zh: "2. 流程控制", en: "2. Control Flow" },
    file: "match_basics.lin",
    title: { zh: "match 模式匹配", en: "match Expressions" },
    body: {
      zh: `<p><code>match</code> 同样是表达式，用 <code>=&gt;</code> 分隔模式与结果，<code>_</code> 作为通配兜底分支。</p>
<p>编译器会静态检查枚举匹配是否<strong>穷尽</strong>，漏掉任何分支都会在编译期直接报错。</p>`,
      en: `<p><code>match</code> is an expression using <code>=&gt;</code> arms and <code>_</code> as a wildcard fallback. Enum matches are checked for <strong>exhaustiveness</strong> at compile time.</p>`
    },
    code: `fun DescribeCode(code: I64) -> String {
    match code {
        200 => "OK"
        404 => "Not Found"
        500 => "Server Error"
        _ => "Other (\${code})"
    }
}

pub fun Main() -> I64 {
    Println(DescribeCode(200))
    Println(DescribeCode(404))
    Println(DescribeCode(418))
    0
}`
  },
  {
    id: "defer",
    level: "beginner",
    chapter: { zh: "2. 流程控制", en: "2. Control Flow" },
    file: "defer.lin",
    title: { zh: "defer 延迟清理", en: "defer Cleanup" },
    body: {
      zh: `<p><code>defer</code> 用于登记“离开当前函数/作用域前必执行”的清理逻辑。多个 <code>defer</code> 按 <strong>LIFO（后进先出）</strong>顺序执行，即使函数提前 <code>return</code> 也依然会运行。</p>`,
      en: `<p><code>defer</code> schedules cleanup to run when leaving the current scope. Multiple defers execute in <strong>LIFO (last-in, first-out)</strong> order, even on early <code>return</code>.</p>`
    },
    code: `fun Work() -> I64 {
    Println("1. acquire")
    defer { Println("4. cleanup A (registered first)") }
    defer { Println("3. cleanup B (registered second)") }
    Println("2. working")
    42
}

pub fun Main() -> I64 {
    let v = Work()
    Println("result = \${v}")
    0
}`
  },
  {
    id: "ex-basics",
    level: "beginner",
    exercise: true,
    chapter: { zh: "2. 流程控制", en: "2. Control Flow" },
    file: "ex_fizzbuzz.lin",
    title: { zh: "练习：FizzBuzz", en: "Exercise: FizzBuzz" },
    body: {
      zh: `<p>实现 <code>FizzBuzz(n: I64) -> String</code>：</p>
<ul>
<li>能同时被 3 和 5 整除返回 <code>"FizzBuzz"</code>；</li>
<li>仅能被 3 整除返回 <code>"Fizz"</code>；</li>
<li>仅能被 5 整除返回 <code>"Buzz"</code>；</li>
<li>其他情况返回数字字符串 <code>n.ToString()</code>。</li>
</ul>
<p>点击「运行」，当下方所有校验都通过（<code>exit 0</code>）时自动过关！</p>`,
      en: `<p>Implement <code>FizzBuzz(n: I64) -> String</code> returning <code>"FizzBuzz"</code> for multiples of 15, <code>"Fizz"</code> for 3, <code>"Buzz"</code> for 5, or <code>n.ToString()</code> otherwise.</p>
<p>Run the code until every check passes (<code>exit 0</code>).</p>`
    },
    hint: {
      zh: "先判断 <code>n % 15 == 0</code>，再分别判断 <code>n % 3 == 0</code> 与 <code>n % 5 == 0</code>，最后返回 <code>n.ToString()</code>。",
      en: "Check <code>n % 15 == 0</code> first, then <code>n % 3 == 0</code> and <code>n % 5 == 0</code>, falling back to <code>n.ToString()</code>."
    },
    code: `fun FizzBuzz(n: I64) -> String {
    // TODO: 补全逻辑
    n.ToString()
}

pub fun Main() -> I64 {
    if FizzBuzz(1) != "1" { Println("FAIL: FizzBuzz(1)"); return 1 }
    if FizzBuzz(3) != "Fizz" { Println("FAIL: FizzBuzz(3)"); return 1 }
    if FizzBuzz(5) != "Buzz" { Println("FAIL: FizzBuzz(5)"); return 1 }
    if FizzBuzz(15) != "FizzBuzz" { Println("FAIL: FizzBuzz(15)"); return 1 }
    Println("All FizzBuzz checks passed!")
    0
}`,
    solution: `fun FizzBuzz(n: I64) -> String {
    if n % 15 == 0 {
        "FizzBuzz"
    } else if n % 3 == 0 {
        "Fizz"
    } else if n % 5 == 0 {
        "Buzz"
    } else {
        n.ToString()
    }
}

pub fun Main() -> I64 {
    if FizzBuzz(1) != "1" { Println("FAIL: FizzBuzz(1)"); return 1 }
    if FizzBuzz(3) != "Fizz" { Println("FAIL: FizzBuzz(3)"); return 1 }
    if FizzBuzz(5) != "Buzz" { Println("FAIL: FizzBuzz(5)"); return 1 }
    if FizzBuzz(15) != "FizzBuzz" { Println("FAIL: FizzBuzz(15)"); return 1 }
    Println("All FizzBuzz checks passed!")
    0
}`
  },

  // ============================================================
  // 初级篇 · 3. 函数与集合
  // ============================================================
  {
    id: "functions",
    level: "beginner",
    chapter: { zh: "3. 函数与集合", en: "3. Functions & Collections" },
    file: "functions.lin",
    title: { zh: "函数与 var 参数", en: "Functions & var Parameters" },
    body: {
      zh: `<p>函数用 <code>fun</code> 声明，<code>pub</code> 表示对外导出。函数体最后一个表达式自动作为返回值，也可以显式使用 <code>return</code>。</p>
<p>参数默认不可变；如果需要在函数内修改调用者传入的变量，需同时在声明处和<strong>调用处</strong>显式写出 <code>var</code>（如 <code>ClampToZero(var n)</code>）。</p>`,
      en: `<p>Declare functions with <code>fun</code> (and <code>pub</code> to export). The final expression is returned implicitly, or use <code>return</code> explicitly.</p>
<p>Parameters are immutable unless marked <code>var</code> — both in the signature and at the call site (<code>ClampToZero(var n)</code>).</p>`
    },
    code: `fun Greet(prefix: String, name: String) -> String {
    "\${prefix}, \${name}!"
}

fun ClampToZero(var x: I64) {
    if x < 0 {
        x = 0
    }
}

pub fun Main() -> I64 {
    Println(Greet("Hi", "Lin"))
    Println(Greet("Hello", "WASM"))
    var n = -7
    ClampToZero(var n)
    Println("clamped = \${n}")
    0
}`
  },
  {
    id: "variadic",
    level: "beginner",
    chapter: { zh: "3. 函数与集合", en: "3. Functions & Collections" },
    file: "variadic.lin",
    title: { zh: "类型安全可变参数 ...T", en: "Variadic Parameters" },
    body: {
      zh: `<p>函数最后一个参数可以写成 <code>nums: ...T</code>，在函数体内精确等价于只读切片 <code>Slice[T]</code>。</p>
<p>调用时既可以直接传多个实参，也可以用 <code>...slice</code> 将已有 <code>Slice[T]</code> 零拷贝展开转发。</p>`,
      en: `<p>The last parameter of a function can be variadic (<code>nums: ...T</code>), which behaves as a read-only <code>Slice[T]</code> inside the body.</p>
<p>Pass individual arguments directly, or forward an existing slice with <code>...slice</code> (zero-copy).</p>`
    },
    code: `fun SumAll(nums: ...I64) -> I64 {
    var total = 0
    for x in nums {
        total += x
    }
    total
}

pub fun Main() -> I64 {
    Println("direct = \${SumAll(1, 2, 3, 4)}")
    let extra = [10, 20, 30]
    Println("spread = \${SumAll(...extra.AsSlice())}")
    0
}`
  },
  {
    id: "imports",
    level: "beginner",
    chapter: { zh: "3. 函数与集合", en: "3. Functions & Collections" },
    file: "imports.lin",
    title: { zh: "模块导入与可见性", en: "Imports & Visibility" },
    body: {
      zh: `<p>Lin 提供三种 <code>import</code> 写法：</p>
<ul>
<li>默认导入：<code>import std.path</code>，用末段名 <code>path.Path</code> 访问；</li>
<li>别名导入：<code>import core.math as m</code>，用 <code>m.MaxI64</code> 访问；</li>
<li>按需导入：<code>import core.math { AbsI64; ClampI64 }</code>，直接裸名调用。</li>
</ul>
<p>可见性分为三档：默认模块私有、<code>internal</code>（当前包内可见）、<code>pub</code>（对外公开）。</p>`,
      en: `<p>Lin supports three <code>import</code> forms:</p>
<ul>
<li>Default: <code>import std.path</code> (qualified as <code>path.Path</code>);</li>
<li>Aliased: <code>import core.math as m</code> (qualified as <code>m.MaxI64</code>);</li>
<li>Selective: <code>import core.math { AbsI64; ClampI64 }</code> (used unqualified).</li>
</ul>
<p>Visibility levels are private (default), <code>internal</code> (package-wide), and <code>pub</code> (exported).</p>`
    },
    docs: [["std.path", "docs/std.path.html"], ["core.math", "docs/core.math.html"]],
    code: `import std.path
import core.math as m
import core.math { AbsI64; ClampI64 }

pub fun Main() -> I64 {
    let p = path.Path.New("src").Join("main.lin").AsString()
    let clamped = ClampI64(AbsI64(-42), 0, 100)
    let bigger = m.MaxI64(clamped, 60)
    Println("path=\${p}, clamped=\${clamped}, max=\${bigger}")
    0
}`
  },
  {
    id: "anon-structs",
    level: "beginner",
    chapter: { zh: "3. 函数与集合", en: "3. Functions & Collections" },
    file: "anon_structs.lin",
    title: { zh: "匿名结构与多返回值", en: "Anonymous Structs" },
    body: {
      zh: `<p>Lin 的匿名结构采用结构等价，字段默认全部 <code>pub</code>，适合轻量多返回值与临时组合数据。它有两种形态：</p>
<ul>
<li><strong>位置匿名结构</strong> <code>struct(A, B)</code>（类似其他语言的元组）：用 <code>.(a, b)</code> 构造，通过 <code>.0</code> / <code>.1</code> 访问，或用 <code>let .(a, b) = ...</code> 解构；</li>
<li><strong>具名字段匿名结构</strong> <code>struct { q: A; r: B }</code>：用 <code>.{ q: a; r: b }</code> 构造，通过 <code>.q</code> / <code>.r</code> 访问，或用 <code>let .{ q; r } = ...</code> 解构。</li>
</ul>`,
      en: `<p>Lin's anonymous structs are structurally typed with all fields <code>pub</code> — ideal for lightweight multiple returns. There are two forms:</p>
<ul>
<li><strong>Positional anonymous struct</strong> <code>struct(A, B)</code> (similar to tuples in other languages): construct with <code>.(a, b)</code>, read via <code>.0</code> / <code>.1</code>, or destructure with <code>let .(a, b) = ...</code>;</li>
<li><strong>Named-field anonymous struct</strong> <code>struct { q: A; r: B }</code>: construct with <code>.{ q: a; r: b }</code>, read via <code>.q</code> / <code>.r</code>, or destructure with <code>let .{ q; r } = ...</code>.</li>
</ul>`
    },
    code: `fun DivMod(a: I64, b: I64) -> struct(I64, I64) {
    .(a / b, a % b)
}

fun DivModNamed(a: I64, b: I64) -> struct { q: I64; r: I64 } {
    .{ q: a / b; r: a % b }
}

pub fun Main() -> I64 {
    let pair = DivMod(17, 5)
    let .(q1, r1) = pair
    Println("positional: .0=\${pair.0}, .1=\${pair.1} (q=\${q1}, r=\${r1})")

    let res = DivModNamed(17, 5)
    let .{ q; r } = res
    Println("named: q=\${res.q}, r=\${res.r} (q=\${q}, r=\${r})")
    0
}`
  },
  {
    id: "lists-slices",
    level: "beginner",
    chapter: { zh: "3. 函数与集合", en: "3. Functions & Collections" },
    file: "lists_slices.lin",
    title: { zh: "List 与 Slice 视图", en: "List & Slice Views" },
    body: {
      zh: `<p><code>List[T]</code> 是内置动态连续数组，字面量写法 <code>[10, 20, 30]</code>。空列表需写明元素类型：<code>let empty: List[String] = []</code>。</p>
<p><code>.AsSlice()</code> 返回零拷贝借用视图 <code>Slice[T]</code>，可统一传给不关心底层容器来源的函数。</p>`,
      en: `<p><code>List[T]</code> is the built-in growable array written <code>[10, 20, 30]</code>. Empty lists require an explicit type annotation.</p>
<p><code>.AsSlice()</code> returns a zero-copy <code>Slice[T]</code> view.</p>`
    },
    docs: [["std.prelude::List", "docs/std.prelude.List.html"], ["core.prelude::Slice", "docs/core.prelude.Slice.html"]],
    code: `fun SumSlice(xs: Slice[I64]) -> I64 {
    var total = 0
    for x in xs {
        total += x
    }
    total
}

pub fun Main() -> I64 {
    let nums = [10, 20, 30]
    nums.Push(40)
    Println("first=\${nums[0]}, len=\${nums.Len()}")
    Println("sum=\${SumSlice(nums.AsSlice())}")
    0
}`
  },
  {
    id: "maps-sets",
    level: "beginner",
    chapter: { zh: "3. 函数与集合", en: "3. Functions & Collections" },
    file: "maps_sets.lin",
    title: { zh: "Map 与 Set", en: "Map & Set" },
    body: {
      zh: `<p><code>Map[K, V]</code> 是内置哈希映射表，支持字面量 <code>["alice": 95, "bob": 88]</code>、<code>GetOr</code>、<code>Set</code> 和双变量遍历 <code>for k, v in scores</code>。</p>
<p><code>Set[T]</code> 是去重哈希集合，常用 <code>Add</code>、<code>Has</code>、<code>Delete</code>。</p>`,
      en: `<p><code>Map[K, V]</code> is a built-in hash map supporting <code>["k": v]</code> literals, <code>GetOr</code>, <code>Set</code>, and <code>for k, v in map</code>.</p>
<p><code>Set[T]</code> stores unique values with <code>Add</code>, <code>Has</code>, and <code>Delete</code>.</p>`
    },
    docs: [["std.prelude::Map", "docs/std.prelude.Map.html"], ["std.prelude::Set", "docs/std.prelude.Set.html"]],
    code: `pub fun Main() -> I64 {
    let scores = ["alice": 95, "bob": 88]
    scores.Set("carol", 92)
    Println("bob=\${scores.GetOr("bob", 0)}")
    for k, v in scores {
        Println("\${k} => \${v}")
    }

    let tags: Set[String] = Set.New()
    tags.Add("native")
    tags.Add("wasm")
    tags.Add("native")
    Println("unique tags=\${tags.Len()}, has wasm=\${tags.Has("wasm")}")
    0
}`
  },
  {
    id: "arrays",
    level: "beginner",
    chapter: { zh: "3. 函数与集合", en: "3. Functions & Collections" },
    file: "arrays.lin",
    title: { zh: "定长数组 Array[T, N]", en: "Fixed Arrays" },
    body: {
      zh: `<p><code>Array[T, N]</code> 是零 GC 的固定长度值语义数组，长度 <code>N</code> 是类型的一部分。可用 <code>Array[I64, 4].Zero()</code> 零初始化，并通过 <code>.AsSlice()</code> 取视图。</p>`,
      en: `<p><code>Array[T, N]</code> is a zero-GC fixed-size value array where length <code>N</code> is part of the type. Use <code>Zero()</code> to initialize and <code>.AsSlice()</code> for a view.</p>`
    },
    docs: [["core.prelude::Array", "docs/core.prelude.Array.html"]],
    code: `pub fun Main() -> I64 {
    var buf: Array[I64, 4] = [1, 2, 3, 4]
    buf[2] = 30
    let view = buf.AsSlice()
    var sum = 0
    for v in view {
        sum += v
    }
    Println("len=\${buf.Len()}, buf[2]=\${buf[2]}, sum=\${sum}")
    0
}`
  },
  {
    id: "ex-collections",
    level: "beginner",
    exercise: true,
    chapter: { zh: "3. 函数与集合", en: "3. Functions & Collections" },
    file: "ex_collections.lin",
    title: { zh: "练习：统计单词频次", en: "Exercise: Word Count" },
    body: {
      zh: `<p>补全 <code>CountWords(words: Slice[String]) -> Map[String, I64]</code>，统计切片中每个字符串出现的次数。</p>`,
      en: `<p>Complete <code>CountWords(words: Slice[String]) -> Map[String, I64]</code> to count occurrences of each word in the slice.</p>`
    },
    hint: {
      zh: "创建 <code>let counts: Map[String, I64] = [:]</code>，遍历 <code>words</code> 时用 <code>counts.Set(w, counts.GetOr(w, 0) + 1)</code> 更新计数。",
      en: "Create <code>let counts: Map[String, I64] = [:]</code> and update with <code>counts.Set(w, counts.GetOr(w, 0) + 1)</code>."
    },
    code: `fun CountWords(words: Slice[String]) -> Map[String, I64] {
    let counts: Map[String, I64] = [:]
    // TODO: 遍历 words 并累加计数
    counts
}

pub fun Main() -> I64 {
    let words = ["lin", "go", "lin", "rust", "lin", "go"]
    let m = CountWords(words.AsSlice())
    if m.GetOr("lin", 0) != 3 { Println("FAIL: lin count"); return 1 }
    if m.GetOr("go", 0) != 2 { Println("FAIL: go count"); return 1 }
    if m.GetOr("rust", 0) != 1 { Println("FAIL: rust count"); return 1 }
    Println("Word count passed!")
    0
}`,
    solution: `fun CountWords(words: Slice[String]) -> Map[String, I64] {
    let counts: Map[String, I64] = [:]
    for w in words {
        counts.Set(w, counts.GetOr(w, 0) + 1)
    }
    counts
}

pub fun Main() -> I64 {
    let words = ["lin", "go", "lin", "rust", "lin", "go"]
    let m = CountWords(words.AsSlice())
    if m.GetOr("lin", 0) != 3 { Println("FAIL: lin count"); return 1 }
    if m.GetOr("go", 0) != 2 { Println("FAIL: go count"); return 1 }
    if m.GetOr("rust", 0) != 1 { Println("FAIL: rust count"); return 1 }
    Println("Word count passed!")
    0
}`
  },

  // ============================================================
  // 初级篇 · 4. 类型、方法与错误
  // ============================================================
  {
    id: "structs-methods",
    level: "beginner",
    chapter: { zh: "4. 类型、方法与错误", en: "4. Types, Methods & Errors" },
    file: "structs.lin",
    title: { zh: "struct 与 def 方法", en: "Structs & Methods" },
    body: {
      zh: `<p>Lin 把数据与行为分开定义：<code>struct</code> 只放字段（默认私有，<code>pub</code> 对外），<code>def TypeName { ... }</code> 放构造函数与方法。</p>
<p>方法接收者写 <code>self</code>（只读）或 <code>var self</code>（原地修改）。值类型和 <code>^Type</code> 托管引用都可以直接调用。</p>`,
      en: `<p>Lin separates data from behavior: <code>struct</code> holds fields, and <code>def TypeName { ... }</code> defines constructors and methods.</p>
<p>Receivers use <code>self</code> (read-only) or <code>var self</code> (mutating).</p>`
    },
    code: `struct Counter {
    pub label: String
    pub value: I64 = 0
}

def Counter {
    pub fun New(label: String) -> Counter {
        Counter{ label: label }
    }

    pub fun Inc(var self, delta: I64) {
        self.value += delta
    }

    pub fun Summary(self) -> String {
        "\${self.label}: \${self.value}"
    }
}

pub fun Main() -> I64 {
    var c = Counter.New("hits")
    c.Inc(3)
    c.Inc(4)
    Println(c.Summary())
    0
}`
  },
  {
    id: "value-vs-box",
    level: "beginner",
    chapter: { zh: "4. 类型、方法与错误", en: "4. Types, Methods & Errors" },
    file: "value_vs_box.lin",
    title: { zh: "值语义 vs box 堆引用", en: "Value Semantics vs box" },
    body: {
      zh: `<p><code>struct</code> 默认是<strong>值语义</strong>：赋值会拷贝一份独立数据。需要共享可变状态或递归数据结构（如链表节点）时，用 <code>box</code> 在托管堆上分配并得到 <code>^T</code> 引用。</p>`,
      en: `<p>Structs have <strong>value semantics</strong> by default — assignment copies them. Use <code>box</code> to allocate on the managed heap and get a shared <code>^T</code> reference (also useful for recursive types).</p>`
    },
    code: `struct Point {
    pub x: I64
    pub y: I64
}

pub fun Main() -> I64 {
    var p1 = Point{ x: 1; y: 2 }
    var p2 = p1
    p2.x = 99
    Println("value: p1.x=\${p1.x}, p2.x=\${p2.x}")

    let r1: ^Point = box Point{ x: 1; y: 2 }
    let r2 = r1
    r2.x = 99
    Println("boxed: r1.x=\${r1.x}, r2.x=\${r2.x}")
    0
}`
  },
  {
    id: "enums",
    level: "beginner",
    chapter: { zh: "4. 类型、方法与错误", en: "4. Types, Methods & Errors" },
    file: "enums.lin",
    title: { zh: "枚举 enum（带载荷与底层整数）", en: "Enums (Payloads & Int-Backed)" },
    body: {
      zh: `<p>Lin 的 <code>enum</code> 有两种常用形态：</p>
<ul>
<li><strong>带载荷代数枚举</strong>：支持无载荷变体（<code>Point</code>）、位置载荷（<code>Square(I64)</code>）与具名载荷（<code>Rect { w: I64; h: I64 }</code>），构造和匹配时可用简写 <code>.Variant(...)</code>；</li>
<li><strong>底层整数枚举</strong>：写成 <code>enum(I32) HttpStatus { Ok = 200; NotFound = 404 }</code>（底层类型须为 64 位及以内整数）。用 <code>as I32</code> 读取底层整数，用自动生成的 <code>FromRaw(n)</code> 安全还原为 <code>?HttpStatus</code>。</li>
</ul>`,
      en: `<p>Lin's <code>enum</code> comes in two forms:</p>
<ul>
<li><strong>Algebraic enums with payloads</strong>: unit variants (<code>Point</code>), positional payloads (<code>Square(I64)</code>), and named-field payloads (<code>Rect { w: I64; h: I64 }</code>), using shorthand <code>.Variant(...)</code>;</li>
<li><strong>Integer-backed enums</strong>: <code>enum(I32) HttpStatus { Ok = 200; NotFound = 404 }</code> (up to 64-bit integer). Read the raw value via <code>as I32</code>, and convert safely with the generated <code>FromRaw(n) -> ?HttpStatus</code>.</li>
</ul>`
    },
    code: `enum Shape {
    Square(I64)
    Rect { w: I64; h: I64 }
    Point
}

enum(I32) HttpStatus {
    Ok = 200
    NotFound = 404
}

fun Area(s: Shape) -> I64 {
    match s {
        .Square(a) => a * a
        .Rect { w; h } => w * h
        .Point => 0
    }
}

pub fun Main() -> I64 {
    let total = Area(.Square(4)) + Area(.Rect{ w: 3; h: 5 }) + Area(.Point)
    Println("total area = \${total}")

    let st: HttpStatus = .NotFound
    Println("status code = \${st as I32}")
    if let .Some(parsed) = HttpStatus.FromRaw(200i32) {
        Println("from raw ok? \${parsed == .Ok}")
    }
    0
}`
  },
  {
    id: "option",
    level: "beginner",
    chapter: { zh: "4. 类型、方法与错误", en: "4. Types, Methods & Errors" },
    file: "option.lin",
    title: { zh: "空值安全 ?T、?. 与 ?[i]", en: "Null Safety (?T, ?. & ?[i])" },
    body: {
      zh: `<p>Lin 没有隐式 <code>null</code>。可能缺失的值必须写成 <code>?T</code>（<code>Option[T]</code> 的简写），通过 <code>??</code> 默认值、<code>if let .Some(v)</code> 或 <code>match</code> 安全解包。</p>
<p>对可选值还可以使用 <strong>可选链</strong> <code>user?.nickname</code> 和 <strong>可选下标</strong> <code>items?[0]</code>：遇到 <code>.None</code> 自动短路返回 <code>.None</code>。</p>`,
      en: `<p>Lin has no implicit <code>null</code>. Optional values are typed <code>?T</code> (shorthand for <code>Option[T]</code>) and unwrapped via <code>??</code>, <code>if let .Some(v)</code>, or <code>match</code>.</p>
<p>Use optional chaining <code>user?.nickname</code> and optional indexing <code>items?[0]</code> to short-circuit on <code>.None</code>.</p>`
    },
    docs: [["core.prelude::Option", "docs/core.prelude.Option.html"]],
    code: `struct Profile {
    pub nickname: ?String
    pub tags: ?List[String]
}

fun DisplayName(u: ?Profile) -> String {
    u?.nickname ?? "anonymous"
}

pub fun Main() -> I64 {
    let a: ?Profile = .Some(Profile{ nickname: .Some("MoGu"); tags: .Some(["lin", "wasm"]) })
    let b: ?Profile = .None
    Println("a=\${DisplayName(a)}, b=\${DisplayName(b)}")
    let firstTag = a?.tags?[0] ?? "none"
    Println("firstTag=\${firstTag}")
    if let .Some(p) = a {
        if let .Some(nick) = p.nickname {
            Println("greeting: \${nick}")
        }
    }
    0
}`
  },
  {
    id: "type-alias",
    level: "beginner",
    chapter: { zh: "4. 类型、方法与错误", en: "4. Types, Methods & Errors" },
    file: "type_alias.lin",
    title: { zh: "透明类型别名 type", en: "Type Aliases" },
    body: {
      zh: `<p>使用 <code>type Alias = Target</code> 为复杂类型（如函数签名、集合或业务 ID）起清晰别名。Lin 的类型别名是<strong>透明的</strong>，与原类型完全等价，零运行时开销。</p>`,
      en: `<p>Use <code>type Alias = Target</code> to give clear names to IDs, collections, or function types. Aliases are <strong>transparent</strong> and identical to the underlying type.</p>`
    },
    code: `type UserId = I64
type Predicate = (I64) -> Bool

fun CountMatch(xs: Slice[I64], pred: Predicate) -> I64 {
    var n = 0
    for x in xs {
        if pred(x) {
            n += 1
        }
    }
    n
}

pub fun Main() -> I64 {
    let id: UserId = 42
    let hits = CountMatch([1, 4, 7, 10].AsSlice(), (x) => x >= 4)
    Println("user=\${id}, hits=\${hits}")
    0
}`
  },
  {
    id: "result-try",
    level: "beginner",
    chapter: { zh: "4. 类型、方法与错误", en: "4. Types, Methods & Errors" },
    file: "result_try.lin",
    title: { zh: "显式错误流 T ! E 与 try", en: "Results (T ! E) & try" },
    body: {
      zh: `<p>可恢复错误使用 <code>Result[T, E]</code>，简写为 <code>T ! E</code>。在同样返回 <code>Result</code> 的函数里，用 <code>try expr</code> 自动解包 <code>.Ok(v)</code>，遇到 <code>.Err(e)</code> 则立即向上层返回。</p>`,
      en: `<p>Recoverable errors use <code>Result[T, E]</code> (shorthand <code>T ! E</code>). Prefix a fallible call with <code>try</code> to unwrap <code>.Ok(v)</code> or return <code>.Err(e)</code> early.</p>`
    },
    docs: [["core.prelude::Result", "docs/core.prelude.Result.html"]],
    code: `fun SafeDiv(a: I64, b: I64) -> I64 ! String {
    if b == 0 {
        return .Err("division by zero")
    }
    .Ok(a / b)
}

fun Compute(a: I64, b: I64) -> I64 ! String {
    let q = try SafeDiv(a, b)
    .Ok(q + 10)
}

pub fun Main() -> I64 {
    for d in [4, 0] {
        match Compute(20, d) {
            .Ok(v) => Println("20/\${d}+10 = \${v}")
            .Err(e) => Println("error: \${e}")
        }
    }
    0
}`
  },
  {
    id: "ex-types",
    level: "beginner",
    exercise: true,
    chapter: { zh: "4. 类型、方法与错误", en: "4. Types, Methods & Errors" },
    file: "ex_types.lin",
    title: { zh: "练习：解析并校验端口", en: "Exercise: Parse Port" },
    body: {
      zh: `<p>结合 <code>Result</code>、<code>std.strings</code> 的 <code>I64.Parse</code> 和 <code>Option</code>，补全 <code>ParsePort(raw: String) -> I64 ! String</code>：</p>
<ul>
<li>非数字字符串返回 <code>.Err("invalid number")</code>；</li>
<li>端口不在 <code>1..65535</code> 范围内返回 <code>.Err("out of range")</code>；</li>
<li>合法时返回 <code>.Ok(port)</code>。</li>
</ul>`,
      en: `<p>Complete <code>ParsePort(raw: String) -> I64 ! String</code> using <code>I64.Parse</code> from <code>std.strings</code>: return <code>.Err("invalid number")</code> for non-integers, <code>.Err("out of range")</code> outside <code>1..65535</code>, and <code>.Ok(port)</code> otherwise.</p>`
    },
    hint: {
      zh: "用 <code>match I64.Parse(raw) { .Some(p) => ..., .None => return .Err(\"invalid number\") }</code>。",
      en: "Use <code>match I64.Parse(raw)</code> to extract the number, then check <code>p &lt; 1 || p &gt; 65535</code>."
    },
    code: `import std.strings

fun ParsePort(raw: String) -> I64 ! String {
    // TODO: 使用 I64.Parse(raw) 解析并校验范围 1..65535
    .Err("todo")
}

pub fun Main() -> I64 {
    if ParsePort("8080") != .Ok(8080) { Println("FAIL: 8080"); return 1 }
    if ParsePort("abc") != .Err("invalid number") { Println("FAIL: abc"); return 1 }
    if ParsePort("70000") != .Err("out of range") { Println("FAIL: 70000"); return 1 }
    if ParsePort("0") != .Err("out of range") { Println("FAIL: 0"); return 1 }
    Println("Port validation passed!")
    0
}`,
    solution: `import std.strings

fun ParsePort(raw: String) -> I64 ! String {
    let p = match I64.Parse(raw) {
        .Some(v) => v
        .None => return .Err("invalid number")
    }
    if p < 1 || p > 65535 {
        return .Err("out of range")
    }
    .Ok(p)
}

pub fun Main() -> I64 {
    if ParsePort("8080") != .Ok(8080) { Println("FAIL: 8080"); return 1 }
    if ParsePort("abc") != .Err("invalid number") { Println("FAIL: abc"); return 1 }
    if ParsePort("70000") != .Err("out of range") { Println("FAIL: 70000"); return 1 }
    if ParsePort("0") != .Err("out of range") { Println("FAIL: 0"); return 1 }
    Println("Port validation passed!")
    0
}`
  },
  {
    id: "beginner-complete",
    level: "beginner",
    milestone: true,
    chapter: { zh: "初级篇 · 结业", en: "Beginner · Complete" },
    title: { zh: "恭喜完成初级篇！", en: "Beginner Track Complete!" },
    subtitle: {
      zh: "你已经掌握了 Lin 的核心语法与日常编程范式，可以顺畅编写结构清晰、错误处理显式的 Lin 程序了。",
      en: "You've mastered Lin's core syntax and everyday idioms—ready to write clean programs with explicit error handling."
    },
    highlights: {
      zh: [
        "变量绑定、数值类型、字符串插值与原始字符串 #\"...\"#",
        "表达式化的 if / match 分支、范围与带标签循环",
        "函数、可变参数、Array / List / Map / Set 与匿名结构",
        "struct、enum、方法定义、Option（?. / ??）与 T ! E / try"
      ],
      en: [
        "Bindings, numeric types, string interpolation & raw #\"...\"# strings",
        "Expression-based if / match, ranges & labeled loops",
        "Functions, variadic params, collections & anonymous structs",
        "Structs, enums, methods, Option (?. / ??) & T ! E / try"
      ]
    },
    code: ""
  },

  // ============================================================
  // 高级篇 · 5. 泛型、Trait 与闭包
  // ============================================================
  {
    id: "generics",
    level: "advanced",
    chapter: { zh: "5. 泛型、Trait 与闭包", en: "5. Generics, Traits & Closures" },
    file: "generics.lin",
    title: { zh: "泛型函数与泛型结构体", en: "Generics" },
    body: {
      zh: `<p>泛型参数放在方括号 <code>[T]</code> 中。编译器会按实际调用类型进行<strong>单态化</strong>（泛型固有方法按调用点懒单态化），既零运行时开销又保持编译迅速。</p>`,
      en: `<p>Type parameters go in square brackets <code>[T]</code>. Lin monomorphizes generic types and lazily instantiates inherent generic methods per call site for zero runtime overhead.</p>`
    },
    code: `struct Pair[A, B] {
    pub first: A
    pub second: B
}

fun Swap[A, B](p: Pair[A, B]) -> Pair[B, A] {
    Pair[B, A]{ first: p.second; second: p.first }
}

pub fun Main() -> I64 {
    let p = Pair[String, I64]{ first: "age"; second: 20 }
    let s = Swap(p)
    Println("\${s.first} -> \${s.second}")
    0
}`
  },
  {
    id: "traits-impl",
    level: "advanced",
    chapter: { zh: "5. 泛型、Trait 与闭包", en: "5. Generics, Traits & Closures" },
    file: "traits.lin",
    title: { zh: "trait 与 where 约束", en: "Traits & where Bounds" },
    body: {
      zh: `<p><code>trait</code> 定义共享行为接口。为类型实现 trait 的语法是 <strong><code>def TypeName: TraitName { ... }</code></strong>（不需要也不使用 <code>for</code>）。</p>
<p>在泛型函数上用 <code>where T: TraitName</code> 添加静态约束。</p>`,
      en: `<p>A <code>trait</code> declares shared behavior. Implement it for a type with <strong><code>def TypeName: TraitName { ... }</code></strong>, and constrain generics with <code>where T: TraitName</code>.</p>`
    },
    code: `trait Display {
    fun Show(self) -> String
}

struct Book { pub title: String; pub pages: I64 }
struct Movie { pub title: String; pub mins: I64 }

def Book: Display {
    pub fun Show(self) -> String { "Book: \${self.title} (\${self.pages}p)" }
}

def Movie: Display {
    pub fun Show(self) -> String { "Movie: \${self.title} (\${self.mins}m)" }
}

fun PrintCard[T](item: T) where T: Display {
    Println("[card] " + item.Show())
}

pub fun Main() -> I64 {
    PrintCard(Book{ title: "Lin Guide"; pages: 120 })
    PrintCard(Movie{ title: "Inception"; mins: 148 })
    0
}`
  },
  {
    id: "operator-traits",
    level: "advanced",
    chapter: { zh: "5. 泛型、Trait 与闭包", en: "5. Generics, Traits & Closures" },
    file: "operator_traits.lin",
    title: { zh: "运算符 Trait 重载", en: "Operator Traits" },
    body: {
      zh: `<p>Lin 通过内置零泛参 Trait 开放运算符重载：<code>Eq</code>（<code>==</code>/<code>!=</code>）、<code>Ord</code>（<code>&lt;</code>/<code>&gt;</code>）、<code>Add</code>/<code>Sub</code>/<code>Mul</code>/<code>Div</code>/<code>Rem</code>、<code>Neg</code> 与位运算 Trait。</p>
<p>实现 <code>Add</code> 后，复合赋值 <code>+=</code> 也会自动可用；多个 Trait 可写在同一个 <code>def Type: T1, T2</code> 块中。</p>`,
      en: `<p>Lin overloads operators via built-in traits: <code>Eq</code>, <code>Ord</code>, <code>Add</code>/<code>Sub</code>/<code>Mul</code>/<code>Div</code>/<code>Rem</code>, <code>Neg</code>, and bitwise traits.</p>
<p>Implementing <code>Add</code> automatically enables <code>+=</code>. Multiple traits can share one <code>def Type: T1, T2</code> block.</p>`
    },
    docs: [["core.prelude::Add", "docs/core.prelude.Add.html"], ["core.prelude::Eq", "docs/core.prelude.Eq.html"]],
    code: `struct Vec2 {
    pub x: I64
    pub y: I64
}

def Vec2: Add, Eq {
    pub fun Add(self, other: Vec2) -> Vec2 {
        Vec2{ x: self.x + other.x; y: self.y + other.y }
    }

    pub fun Eq(self, other: Vec2) -> Bool {
        self.x == other.x && self.y == other.y
    }
}

pub fun Main() -> I64 {
    var a = Vec2{ x: 1; y: 2 }
    let b = Vec2{ x: 3; y: 4 }
    a += b
    let expected = Vec2{ x: 4; y: 6 }
    Println("a=(\${a.x}, \${a.y}), eq=\${a == expected}")
    0
}`
  },
  {
    id: "dyn-trait",
    level: "advanced",
    chapter: { zh: "5. 泛型、Trait 与闭包", en: "5. Generics, Traits & Closures" },
    file: "dyn_trait.lin",
    title: { zh: "dyn Trait 动态分发", en: "Dynamic Dispatch (dyn)" },
    body: {
      zh: `<p>当同一个集合需要存放实现同一 trait 的不同具体类型时，可以使用 <code>dyn Trait</code> 进行运行时动态分发。</p>`,
      en: `<p>When a single collection must hold different concrete types implementing the same trait, use <code>dyn Trait</code> for runtime polymorphic dispatch.</p>`
    },
    code: `trait Speak {
    fun Say(self) -> String
}

struct Cat {}
struct Dog {}

def Cat: Speak { pub fun Say(self) -> String { "meow" } }
def Dog: Speak { pub fun Say(self) -> String { "woof" } }

pub fun Main() -> I64 {
    let pets: List[dyn Speak] = [Cat{}, Dog{}]
    for pet in pets {
        Println(pet.Say())
    }
    0
}`
  },
  {
    id: "closures",
    level: "advanced",
    chapter: { zh: "5. 泛型、Trait 与闭包", en: "5. Generics, Traits & Closures" },
    file: "closures.lin",
    title: { zh: "闭包、高阶函数与尾随 Lambda", en: "Closures & Trailing Lambdas" },
    body: {
      zh: `<p>Lin 的闭包语法非常简洁：单参数可省略括号写成 <code>x => expr</code>，0 参数写 <code>=> expr</code>，多参数或带类型标注写 <code>(x: I64, y: I64) => expr</code>，函数类型写作 <code>(I64) -> I64</code>。</p>
<p>当闭包是函数调用的最后一个实参时，可以写成<strong>尾随 Lambda</strong>（Trailing Lambda）：紧跟调用后的 <code>{ ... }</code>（唯一实参时连空 <code>()</code> 也可省略，且必须包含 <code>=></code>）。</p>`,
      en: `<p>Closures are concise: omit parens for a single parameter (<code>x => expr</code>), write <code>=> expr</code> for zero parameters, or <code>(x: I64, y: I64) => expr</code> for multiple/typed parameters. Function types are written <code>(I64) -> I64</code>.</p>
<p>When a closure is the last argument, write it as a <strong>trailing lambda</strong> <code>{ ... }</code> after the call (always with <code>=></code>; empty <code>()</code> can be omitted when it is the sole argument).</p>`
    },
    code: `fun MakeAdder(base: I64) -> (I64) -> I64 {
    x => x + base
}

fun Apply(nums: Slice[I64], f: (I64) -> I64) -> List[I64] {
    let out: List[I64] = []
    for n in nums {
        out.Push(f(n))
    }
    out
}

fun RunOnce(action: () -> Unit) {
    action()
}

pub fun Main() -> I64 {
    let add10 = MakeAdder(10)
    let res = Apply([1, 2, 3].AsSlice()) { x => add10(x) * 2 }
    for v in res {
        Println("\${v}")
    }
    RunOnce { => Println("trailing lambda!") }
    0
}`
  },
  {
    id: "derive",
    level: "advanced",
    chapter: { zh: "5. 泛型、Trait 与闭包", en: "5. Generics, Traits & Closures" },
    file: "derive.lin",
    title: { zh: "@Derive 自动派生", en: "Deriving Traits" },
    body: {
      zh: `<p>使用 <code>@Derive(.Ord, .ToString)</code> 可以让编译器为结构体或枚举自动生成标准 trait 实现，减少样板代码（也支持带方括号的列表写法 <code>@Derive([.Ord, .ToString])</code>）。</p>`,
      en: `<p>Use <code>@Derive(.Ord, .ToString)</code> to automatically generate standard trait implementations for structs and enums (bracketed <code>@Derive([.Ord, .ToString])</code> is also accepted).</p>`
    },
    docs: [["core.prelude::DeriveTrait", "docs/core.prelude.DeriveTrait.html"]],
    code: `@Derive(.Ord, .ToString)
struct Version {
    pub major: I64
    pub minor: I64
}

pub fun Main() -> I64 {
    let a = Version{ major: 0; minor: 20 }
    let b = Version{ major: 0; minor: 21 }
    Println("a = " + a.ToString())
    Println("b = " + b.ToString())
    Println("a < b? \${a < b}")
    0
}`
  },
  {
    id: "ex-generics",
    level: "advanced",
    exercise: true,
    chapter: { zh: "5. 泛型、Trait 与闭包", en: "5. Generics, Traits & Closures" },
    file: "ex_generics.lin",
    title: { zh: "练习：实现泛型 Filter", en: "Exercise: Generic Filter" },
    body: {
      zh: `<p>补全泛型函数 <code>FilterItems[T](xs: Slice[T], pred: (T) -> Bool) -> List[T]</code>，返回所有满足 <code>pred(x)</code> 的元素。</p>`,
      en: `<p>Complete the generic function <code>FilterItems[T](xs: Slice[T], pred: (T) -> Bool) -> List[T]</code> returning elements matching <code>pred(x)</code>.</p>`
    },
    hint: {
      zh: "新建 <code>let out: List[T] = []</code>，遍历 <code>xs</code>，当 <code>pred(x)</code> 为真时调用 <code>out.Push(x)</code>。",
      en: "Allocate <code>let out: List[T] = []</code>, loop over <code>xs</code>, and call <code>out.Push(x)</code> when <code>pred(x)</code> is true."
    },
    code: `fun FilterItems[T](xs: Slice[T], pred: (T) -> Bool) -> List[T] {
    let out: List[T] = []
    // TODO: 保留满足 pred(x) 的元素
    out
}

pub fun Main() -> I64 {
    let nums = [1, 2, 3, 4, 5, 6]
    let evens = FilterItems(nums.AsSlice()) { x => x % 2 == 0 }
    if evens.Len() != 3 { Println("FAIL: len"); return 1 }
    if evens[0] != 2 || evens[2] != 6 { Println("FAIL: values"); return 1 }
    Println("Generic filter passed!")
    0
}`,
    solution: `fun FilterItems[T](xs: Slice[T], pred: (T) -> Bool) -> List[T] {
    let out: List[T] = []
    for x in xs {
        if pred(x) {
            out.Push(x)
        }
    }
    out
}

pub fun Main() -> I64 {
    let nums = [1, 2, 3, 4, 5, 6]
    let evens = FilterItems(nums.AsSlice()) { x => x % 2 == 0 }
    if evens.Len() != 3 { Println("FAIL: len"); return 1 }
    if evens[0] != 2 || evens[2] != 6 { Println("FAIL: values"); return 1 }
    Println("Generic filter passed!")
    0
}`
  },

  // ============================================================
  // 高级篇 · 6. 惰性序列与异常恢复
  // ============================================================
  {
    id: "seq-pipeline",
    level: "advanced",
    chapter: { zh: "6. 惰性序列与恢复", en: "6. Sequences & Recovery" },
    file: "seq_pipeline.lin",
    title: { zh: "Seq 惰性序列管道", en: "Lazy Seq Pipelines" },
    body: {
      zh: `<p><code>List</code>、<code>Slice</code>、<code>Array</code> 都提供 <code>.Seq()</code>，返回一个惰性迭代器 <code>Seq[T]</code>，可链式组合 <code>Filter</code>、<code>Map</code>、<code>Take</code>、<code>Skip</code>、<code>Enumerate</code>、<code>Fold</code>、<code>ToList</code>、<code>ToSet</code>。</p>`,
      en: `<p><code>List</code>, <code>Slice</code>, and <code>Array</code> expose <code>.Seq()</code> returning a lazy <code>Seq[T]</code> iterator with <code>Filter</code>, <code>Map</code>, <code>Take</code>, <code>Skip</code>, <code>Enumerate</code>, <code>Fold</code>, <code>ToList</code>, and <code>ToSet</code>.</p>`
    },
    docs: [["std.prelude::Seq", "docs/std.prelude.Seq.html"]],
    code: `pub fun Main() -> I64 {
    let nums = [1, 2, 3, 4, 5, 6, 7, 8]
    let sumSq = nums.Seq()
        .Filter { x => x % 2 == 0 }
        .Map { x => x * x }
        .Take(3)
        .Fold(0) { acc, x => acc + x }
    Println("2^2 + 4^2 + 6^2 = \${sumSq}")

    let uniq = [1, 2, 2, 3, 3, 3].Seq().ToSet()
    Println("unique count = \${uniq.Len()}")
    0
}`
  },
  {
    id: "panic-recover",
    level: "advanced",
    localOnly: true,
    localReason: { zh: "需原生运行时", en: "Native runtime" },
    chapter: { zh: "6. 惰性序列与恢复", en: "6. Sequences & Recovery" },
    file: "panic_recover.lin",
    title: { zh: "panic 与 recover", en: "panic & recover" },
    body: {
      zh: `<p>对于确实不可恢复的内部不变量错误，使用 <code>panic("...")</code> 中止当前执行路径。使用 <code>recover { ... }</code> 可以捕获块内发生的 <code>panic</code> 并返回 <code>T ! String</code>（常规业务错误请优先用 <code>Result</code>）。</p>`,
      en: `<p>Use <code>panic("...")</code> for unrecoverable invariant violations. <code>recover { ... }</code> catches panics inside the block and returns <code>T ! String</code> (prefer <code>Result</code> for expected errors).</p>`
    },
    tip: {
      zh: "<code>wasm32-wasi</code> 后端暂未实现完整栈展开恢复，请复制代码到本地执行 <code>lin run panic_recover.lin</code> 体验。",
      en: "The <code>wasm32-wasi</code> backend does not yet support stack-unwinding <code>recover</code>. Run <code>lin run panic_recover.lin</code> locally."
    },
    docs: [["语言规范 · panic 与 recover", "spec/index.html"]],
    code: `fun Risky(trigger: Bool) -> I64 {
    if trigger {
        panic("boom!")
    }
    42
}

pub fun Main() -> I64 {
    for flag in [false, true] {
        let res = recover { Risky(flag) }
        match res {
            .Ok(v) => Println("ok: \${v}")
            .Err(msg) => Println("recovered: " + msg)
        }
    }
    0
}`
  },

  // ============================================================
  // 高级篇 · 7. 编译期与元编程
  // ============================================================
  {
    id: "when-target",
    level: "advanced",
    chapter: { zh: "7. 编译期与元编程", en: "7. Compile-Time Features" },
    file: "when_target.lin",
    title: { zh: "@When 与 BuildTarget", en: "Conditional Compilation" },
    body: {
      zh: `<p><code>@When(...)</code> 让编译器在编译期裁剪代码，支持按操作系统 <code>BuildTarget.OS</code>、架构 <code>BuildTarget.ARCH</code>、指针位宽及能力标志（<code>HAS_FS</code>、<code>HAS_NET</code> 等）分支。</p>
<p>当前浏览器运行环境是 <code>wasm32-wasi</code>，试着跑一下看命中的是哪一支！</p>`,
      en: `<p><code>@When(...)</code> conditionally compiles declarations based on <code>BuildTarget.OS</code>, <code>ARCH</code>, pointer width, and capability flags. In the browser, the target is <code>wasm32-wasi</code>.</p>`
    },
    docs: [["core.prelude::BuildTarget", "docs/core.prelude.BuildTarget.html"]],
    code: `@When(BuildTarget.OS == .Wasi)
fun Platform() -> String { "wasm32-wasi (browser)" }

@When(BuildTarget.OS != .Wasi)
fun Platform() -> String { "native host" }

pub fun Main() -> I64 {
    Println("target: " + Platform())
    Println("ptr bits: \${BuildTarget.POINTER_WIDTH}")
    0
}`
  },
  {
    id: "suppress-attrs",
    level: "advanced",
    chapter: { zh: "7. 编译期与元编程", en: "7. Compile-Time Features" },
    file: "suppress.lin",
    title: { zh: "@Suppress 与 @Inline / @TailRec", en: "Compiler Attributes" },
    body: {
      zh: `<p>Lin 提供丰富的声明级注解来控制编译器行为：</p>
<ul>
<li><code>@Suppress("WARN004")</code>（或文件级 <code>@file:Suppress</code>）：局部抑制指定警告码；</li>
<li><code>@TailRec</code>：强制编译器验证并优化尾递归调用为循环；</li>
<li><code>@Inline</code> / <code>@Cold</code>：指导内联与冷路径布局。</li>
</ul>`,
      en: `<p>Lin attributes control compiler checks and optimizations:</p>
<ul>
<li><code>@Suppress("WARN004")</code> (or <code>@file:Suppress</code>): suppress specific warnings locally;</li>
<li><code>@TailRec</code>: enforce tail-call optimization;</li>
<li><code>@Inline</code> / <code>@Cold</code>: guide inlining and code layout.</li>
</ul>`
    },
    docs: [["core.prelude::Suppress", "docs/core.prelude.Suppress.html"]],
    code: `@TailRec
fun SumTo(n: I64, acc: I64) -> I64 {
    if n <= 0 {
        return acc
    }
    SumTo(n - 1, acc + n)
}

@Suppress("WARN004")
pub fun Main() -> I64 {
    let total = SumTo(100, 0)
    Println("1..100 = \${total}")
    0
}`
  },
  {
    id: "intrinsics",
    level: "advanced",
    chapter: { zh: "7. 编译期与元编程", en: "7. Compile-Time Features" },
    file: "intrinsics.lin",
    title: { zh: "类型内建查询与 DebugString", en: "Type Intrinsics" },
    body: {
      zh: `<p><code>core.prelude</code> 提供零运行时反射开销的泛型内建函数：<code>TypeName[T]()</code>、<code>SizeOf[T]()</code>、<code>AlignOf[T]()</code>；<code>std.prelude</code> 提供 <code>DebugString(val)</code> 快速打印任意值。</p>`,
      en: `<p><code>core.prelude</code> provides zero-overhead type intrinsics (<code>TypeName[T]()</code>, <code>SizeOf[T]()</code>, <code>AlignOf[T]()</code>), and <code>std.prelude</code> provides <code>DebugString(val)</code>.</p>`
    },
    code: `struct Vec3 {
    pub x: F32
    pub y: F32
    pub z: F32
}

pub fun Main() -> I64 {
    Println("type = " + TypeName[Vec3]())
    Println("size = \${SizeOf[Vec3]()} bytes, align = \${AlignOf[Vec3]()}")
    let v = Vec3{ x: 1.0f32; y: 2.0f32; z: 3.0f32 }
    Println("debug = " + DebugString(v))
    0
}`
  },

  // ============================================================
  // 高级篇 · 8. 标准库实战
  // ============================================================
  {
    id: "std-strings",
    level: "advanced",
    chapter: { zh: "8. 标准库实战", en: "8. Standard Library" },
    file: "std_strings.lin",
    title: { zh: "std.strings 文本处理", en: "Text with std.strings" },
    body: {
      zh: `<p>导入 <code>std.strings</code> 后，<code>String</code> 会获得 <code>Trim</code>、<code>Split</code>、<code>Replace</code>、<code>ToAsciiUpper</code>、<code>ToAsciiLower</code>、<code>IndexOf</code> 等扩展方法，各数值类型也获得 <code>.Parse(...)</code>。</p>`,
      en: `<p>Importing <code>std.strings</code> adds <code>Trim</code>, <code>Split</code>, <code>Replace</code>, <code>ToAsciiUpper</code>, <code>ToAsciiLower</code>, <code>IndexOf</code>, and numeric <code>.Parse(...)</code> methods.</p>`
    },
    docs: [["std.strings", "docs/std.strings.html"]],
    code: `import std.strings

pub fun Main() -> I64 {
    let raw = "  lin, wasm, native  "
    let parts = raw.Trim().Split(",")
    let cleaned: List[String] = []
    for p in parts {
        cleaned.Push(p.Trim().ToAsciiUpper())
    }
    Println(String.Join(cleaned.AsSlice(), " | "))
    Println("parsed = \${I64.Parse("42") ?? -1}")
    0
}`
  },
  {
    id: "std-json",
    level: "advanced",
    chapter: { zh: "8. 标准库实战", en: "8. Standard Library" },
    file: "std_json.lin",
    title: { zh: "std.json 解析与读取", en: "JSON with std.json" },
    body: {
      zh: `<p><code>std.json</code> 提供 <code>json.Parse(src) -> Result[JsonValue, JsonError]</code>，以及类型安全的字段访问方法 <code>GetStr</code>、<code>GetBool</code>、<code>GetArr</code>、<code>GetObj</code>。</p>
<p><code>json.Parse</code> 适合处理动态或结构未知的 JSON；如果要直接把 JSON 编解码为强类型 <code>struct</code> / <code>enum</code>，请使用下一节的 <code>@serde.Serializable</code>。</p>`,
      en: `<p><code>std.json</code> offers <code>json.Parse(src) -> Result[JsonValue, JsonError]</code> plus typed accessors such as <code>GetStr</code>, <code>GetBool</code>, <code>GetArr</code>, and <code>GetObj</code>.</p>
<p><code>json.Parse</code> is ideal for dynamic or untyped JSON; for typed <code>struct</code>/<code>enum</code> serialization, use <code>@serde.Serializable</code> in the next lesson.</p>`
    },
    docs: [["std.json", "docs/std.json.html"]],
    code: `import std.json

pub fun Main() -> I64 {
    let input = #"{"name":"Lin","stable":false,"tags":["fast","native"]}"#
    match json.Parse(input) {
        .Ok(jv) => {
            let name = jv.GetStr("name") ?? "?"
            let stable = jv.GetBool("stable") ?? false
            Println("name=\${name}, stable=\${stable}")
        }
        .Err(e) => {
            Println("parse error: " + e.ToString())
        }
    }
    0
}`
  },
  {
    id: "std-serde",
    level: "advanced",
    chapter: { zh: "8. 标准库实战", en: "8. Standard Library" },
    file: "std_serde.lin",
    title: { zh: "std.serde 与类型安全 JSON", en: "Typed JSON with std.serde" },
    body: {
      zh: `<p>为 <code>struct</code> 或 <code>enum</code> 加上 <code>@serde.Serializable</code>，编译器会在编译期生成序列化与反序列化代码；配合 <code>@serde.Field</code> 可定制字段行为（如 <code>rename</code>、<code>skipIfNone: true</code>、<code>skip: true</code>、<code>default: true</code>）。</p>
<p>之后即可直接调用 <code>json.Encode(val)</code> 与 <code>json.Decode[T](src)</code> 完成强类型 JSON 编解码。</p>`,
      en: `<p>Annotate a <code>struct</code> or <code>enum</code> with <code>@serde.Serializable</code> to generate compile-time serialization and deserialization code. Customize individual fields with <code>@serde.Field</code> options such as <code>rename</code>, <code>skipIfNone: true</code>, <code>skip: true</code>, and <code>default: true</code>.</p>
<p>Then call <code>json.Encode(val)</code> and <code>json.Decode[T](src)</code> for strongly typed JSON encoding and decoding.</p>`
    },
    docs: [["std.serde", "docs/std.serde.html"], ["std.json", "docs/std.json.html"]],
    code: `import std.serde
import std.json

@serde.Serializable
struct User {
    pub name: String
    @serde.Field(rename: "user_age")
    pub age: I64
    @serde.Field(skipIfNone: true)
    pub bio: ?String
}

pub fun Main() -> I64 {
    let u = User{ name: "Lin"; age: 3; bio: .None }
    match json.Encode(u) {
        .Ok(encoded) => {
            Println("encoded = " + encoded)
            match json.Decode[User](encoded) {
                .Ok(decoded) => {
                    Println("decoded = \${decoded.name}, age=\${decoded.age}, bio=\${decoded.bio ?? "(none)"}")
                }
                .Err(e) => Println("decode err: " + e.ToString())
            }
        }
        .Err(e) => Println("encode err: " + e.ToString())
    }
    0
}`
  },
  {
    id: "std-path-rand",
    level: "advanced",
    chapter: { zh: "8. 标准库实战", en: "8. Standard Library" },
    file: "path_rand.lin",
    title: { zh: "std.path 与 std.rand", en: "Paths & Randomness" },
    body: {
      zh: `<p><code>std.path</code> 负责纯字符串跨平台路径拼接与归一化（<code>Join</code>、<code>Dir</code>、<code>Base</code>、<code>Ext</code>），无需文件系统权限。</p>
<p><code>std.rand</code> 提供确定性种子伪随机生成器 <code>Rng.FromSeed</code>（也支持从宿主熵源初始化）。</p>`,
      en: `<p><code>std.path</code> manipulates paths purely in memory (<code>Join</code>, <code>Dir</code>, <code>Base</code>, <code>Ext</code>). <code>std.rand</code> offers deterministic <code>Rng.FromSeed</code> as well as entropy-seeded RNGs.</p>`
    },
    docs: [["std.path", "docs/std.path.html"], ["std.rand", "docs/std.rand.html"]],
    code: `import std.path
import std.rand

pub fun Main() -> I64 {
    let p = path.Path.New("src/app").Join("main.lin")
    Println("path=\${p.AsString()}, ext=\${p.Ext()}, base=\${p.Base()}")

    var rng = rand.Rng.FromSeed(2026)
    let roll = rng.NextRange(1, 7)
    Println("dice roll = \${roll}")
    0
}`
  },
  {
    id: "core-math-sort",
    level: "advanced",
    chapter: { zh: "8. 标准库实战", en: "8. Standard Library" },
    file: "math_sort.lin",
    title: { zh: "core.math、core.bits 与 core.sort", en: "Math, Bits & Sort" },
    body: {
      zh: `<p><code>core.*</code> 是零 OS、零 GC 的底层核心库，无论普通程序还是 <code>--bare</code> 裸机目标都可以直接使用。</p>`,
      en: `<p><code>core.*</code> is zero-OS and zero-GC, available identically in normal applications and <code>--bare</code> firmware targets.</p>`
    },
    docs: [["core.math", "docs/core.math.html"], ["core.bits", "docs/core.bits.html"], ["core.sort", "docs/core.sort.html"]],
    code: `import core.math
import core.bits
import core.sort

pub fun Main() -> I64 {
    Println("ClampI64(150, 0, 100) = \${math.ClampI64(150, 0, 100)}")
    Println("CountOnes64(0xF0F0) = \${bits.CountOnes64(0xF0F0)}")

    var xs = [42, 7, 19, 3, 25]
    sort.Sort(var xs)
    Println("sorted? \${sort.IsSorted(xs)}, first=\${xs[0]}, last=\${xs[4]}")
    0
}`
  },
  {
    id: "ex-stdlib",
    level: "advanced",
    exercise: true,
    chapter: { zh: "8. 标准库实战", en: "8. Standard Library" },
    file: "ex_stdlib.lin",
    title: { zh: "练习：解析 JSON 并格式化", en: "Exercise: Parse JSON" },
    body: {
      zh: `<p>使用 <code>std.json</code> 和 <code>std.strings</code> 补全 <code>ExtractTag(payload: String) -> String</code>：解析 JSON 对象中的 <code>"tag"</code> 字符串字段并转为全大写；缺失或解析失败时返回 <code>"UNKNOWN"</code>。</p>`,
      en: `<p>Complete <code>ExtractTag(payload: String) -> String</code> using <code>std.json</code> and <code>std.strings</code>: extract the <code>"tag"</code> string field and uppercase it, returning <code>"UNKNOWN"</code> on failure or missing field.</p>`
    },
    hint: {
      zh: "先 <code>match json.Parse(payload)</code>，在 <code>.Ok(jv)</code> 里用 <code>(jv.GetStr(\"tag\") ?? \"unknown\").ToAsciiUpper()</code>。",
      en: "Match <code>json.Parse(payload)</code> and call <code>(jv.GetStr(\"tag\") ?? \"unknown\").ToAsciiUpper()</code>."
    },
    code: `import std.json
import std.strings

fun ExtractTag(payload: String) -> String {
    // TODO: 解析 JSON 并返回大写 tag 字段
    "UNKNOWN"
}

pub fun Main() -> I64 {
    if ExtractTag(#"{"tag":"wasm"}"#) != "WASM" { Println("FAIL: wasm"); return 1 }
    if ExtractTag(#"{"other":1}"#) != "UNKNOWN" { Println("FAIL: missing"); return 1 }
    if ExtractTag("not json") != "UNKNOWN" { Println("FAIL: invalid"); return 1 }
    Println("JSON exercise passed!")
    0
}`,
    solution: `import std.json
import std.strings

fun ExtractTag(payload: String) -> String {
    match json.Parse(payload) {
        .Ok(jv) => (jv.GetStr("tag") ?? "unknown").ToAsciiUpper()
        .Err(_) => "UNKNOWN"
    }
}

pub fun Main() -> I64 {
    if ExtractTag(#"{"tag":"wasm"}"#) != "WASM" { Println("FAIL: wasm"); return 1 }
    if ExtractTag(#"{"other":1}"#) != "UNKNOWN" { Println("FAIL: missing"); return 1 }
    if ExtractTag("not json") != "UNKNOWN" { Println("FAIL: invalid"); return 1 }
    Println("JSON exercise passed!")
    0
}`
  },

  // ============================================================
  // 高级篇 · 9. 系统级与本地特性
  // ============================================================
  {
    id: "unsafe-alloc",
    level: "advanced",
    chapter: { zh: "9. 系统级与本地特性", en: "9. Systems & Native" },
    file: "unsafe_alloc.lin",
    title: { zh: "unsafe 裸指针与 core.alloc", en: "unsafe & Raw Allocation" },
    body: {
      zh: `<p>涉及裸指针 <code>*T</code> 读写与手动内存分配时，Lin 要求显式写在 <code>unsafe { ... }</code> 块中。配合 <code>defer</code> 释放内存，即使在浏览器 WASM 沙箱里也能安全运行！</p>`,
      en: `<p>Raw pointer access (<code>*T</code>) and manual allocation require explicit <code>unsafe { ... }</code> blocks. Pair allocation with <code>defer</code> to ensure cleanup — this runs right inside the browser WASM sandbox.</p>`
    },
    docs: [["core.alloc", "docs/core.alloc.html"]],
    code: `import core.alloc

pub fun Main() -> I64 {
    unsafe {
        let p = alloc.Alloc[I64](3)
        defer alloc.Free(p)
        p[0] = 100
        p[1] = 40
        p[2] = 2
        Println("sum = \${p[0] + p[1] + p[2]}")
    }
    0
}`
  },
  {
    id: "concurrency-local",
    level: "advanced",
    localOnly: true,
    localReason: { zh: "需原生并发运行时", en: "Native concurrency" },
    chapter: { zh: "9. 系统级与本地特性", en: "9. Systems & Native" },
    file: "concurrency.lin",
    title: { zh: "M:N 协程、<- 与 select", en: "Tasks, <- & select" },
    body: {
      zh: `<p>在原生目标上，Lin 内置 M:N 调度器：用 <code>spawn { ... }</code> 启动轻量协程，用类型安全的 <code>Channel[T]</code> 搭配阻塞运算符 <code>tx &lt;- val</code> / <code>&lt;-rx</code> 通信。</p>
<p><code>select { ... }</code> 可同时等待多个通道分支（注意分支<strong>不使用</strong> <code>=&gt;</code>，且 <code>_ { ... }</code> 为可选非阻塞默认分支）。</p>`,
      en: `<p>On native targets, Lin ships an M:N scheduler: launch tasks with <code>spawn { ... }</code> and communicate over typed <code>Channel[T]</code> using <code>tx &lt;- val</code> and <code>&lt;-rx</code>.</p>
<p><code>select { ... }</code> multiplexes multiple channel arms (no <code>=&gt;</code>; optional non-blocking <code>_ { ... }</code> default arm).</p>`
    },
    tip: {
      zh: "浏览器单线程 WASM 沙箱暂不支持 M:N 抢占式调度，复制此代码到 <code>main.lin</code> 后执行 <code>lin run main.lin</code> 体验。",
      en: "Single-threaded browser WASM does not run the M:N scheduler. Save as <code>main.lin</code> and run <code>lin run main.lin</code> locally."
    },
    docs: [["并发与异步 I/O", "guide/index.html#concurrency"]],
    code: `pub fun Main() -> I64 {
    let ch = Channel[I64].New(4)
    let t = spawn {
        _ = ch <- 42
        0
    }
    _ = t.Join()

    select {
        let v = <-ch {
            Println("received: \${v ?? -1}")
        }
        _ {
            Println("channel empty")
        }
    }
    0
}`
  },
  {
    id: "ffi-bare-local",
    level: "advanced",
    localOnly: true,
    localReason: { zh: "需本地编译器 / FFI", en: "Local CLI / FFI" },
    chapter: { zh: "9. 系统级与本地特性", en: "9. Systems & Native" },
    file: "ffi_bare.lin",
    title: { zh: "C FFI、@NoGC 与 @Bare 裸机", en: "C FFI, @NoGC & @Bare" },
    body: {
      zh: `<p>Lin 支持零胶水层 C ABI 互操作：<code>@Extern</code> 声明外部函数（阻塞型系统调用需显式标注 <code>blocking: true</code>），<code>@Export</code> 导出符号，<code>@NoGC</code> 静态禁止 GC 堆分配，<code>@file:Bare</code> 约束文件仅依赖零 OS 的 <code>core.*</code>。</p>`,
      en: `<p>Lin supports direct C ABI interop: <code>@Extern</code> imports C symbols (mark blocking calls <code>blocking: true</code>), <code>@Export</code> exports them, <code>@NoGC</code> forbids heap allocation, and <code>@file:Bare</code> restricts a file to zero-OS <code>core.*</code>.</p>`
    },
    tip: {
      zh: "本地可执行 <code>lin build --bare</code> 构建零 OS 裸机/UEFI 目标，或直接 <code>lin run</code> 链接系统 C 库。",
      en: "Use <code>lin build --bare</code> locally for zero-OS/UEFI targets, or <code>lin run</code> to link system C libraries."
    },
    docs: [["Unsafe 与 FFI", "guide/index.html#unsafe-ffi-nogc"]],
    code: `@Extern(symbol: "puts", lib: "c", blocking: false)
unsafe fun c_puts(s: *U8) -> I32

@NoGC
pub fun FastAdd(a: I64, b: I64) -> I64 {
    a + b
}

pub fun Main() -> I64 {
    let msg = "Hello from C puts!\\0"
    fixed (msg) {
        unsafe {
            _ = c_puts(msg.AsPtr())
        }
    }
    Println("FastAdd = \${FastAdd(20, 22)}")
    0
}`
  },
  {
    id: "advanced-complete",
    level: "advanced",
    milestone: true,
    chapter: { zh: "高级篇 · 结业", en: "Advanced · Complete" },
    title: { zh: "恭喜通关 Lin 互动教程！", en: "You Completed Tour of Lin!" },
    subtitle: {
      zh: "从基础语法到泛型、闭包、标准库、serde 与系统级特性，你已经走完了 Lin 的完整能力版图。",
      en: "From core syntax to generics, closures, stdlib, serde, and systems programming—you've explored the full Lin language."
    },
    highlights: {
      zh: [
        "泛型、where 约束、运算符 Trait 重载、dyn 与 @Derive",
        "简洁闭包、尾随 Lambda 与 Seq 惰性序列管道",
        "defer、panic / recover、std.strings 与 std.json / std.serde",
        "core.* 零 OS 核心库、unsafe / core.alloc、M:N 协程与 C FFI"
      ],
      en: [
        "Generics, where bounds, operator traits, dyn & @Derive",
        "Concise closures, trailing lambdas & lazy Seq pipelines",
        "defer, panic / recover, std.strings & std.json / std.serde",
        "Zero-OS core.*, unsafe / core.alloc, M:N tasks & C FFI"
      ]
    },
    code: ""
  }
];
