window.LIN_GUIDE_CHAPTERS = [
  {
    id: "getting-started",
    num: "01",
    en: {
      title: "Getting Started",
      lead: "Install the zero-dependency Lin toolchain, run your first native program, and organize multi-package projects with lin.toml.",
      sections: [
        {
          id: "install",
          h: "Installation",
          blocks: [
            { p: "Lin ships as a single self-contained native archive with zero external C compiler or linker dependencies. Download the prebuilt archive for your platform from <a href=\"https://github.com/mogud/lin/releases/latest\" target=\"_blank\" rel=\"noopener\">GitHub Releases</a>:" },
            { ul: [
              "<strong>Windows x86_64</strong>: <code>lin-0.4.0-windows-x86_64.zip</code>",
              "<strong>Linux x86_64</strong>: <code>lin-0.4.0-linux-x86_64.tar.gz</code>",
              "<strong>macOS ARM64</strong>: <code>lin-0.4.0-macos-aarch64.tar.gz</code>",
              "<strong>VS Code Extension</strong>: <code>lin-0.4.0-vscode.vsix</code>"
            ]},
            { p: "Extract the archive, add <code>bin/</code> to your <code>PATH</code>, and verify the installation:" },
            { code: "bash", title: "shell", src: "lin --version\n# lin 0.4.0" }
          ]
        },
        {
          id: "hello-world",
          h: "Hello, Native World",
          blocks: [
            { p: "Create a file named <code>hello.lin</code>. Notice that Lin uses <code>fun</code> for functions, requires no semicolons at line ends, and returns the last expression implicitly." },
            { code: "lin", title: "hello.lin", src: "pub fun Main() -> I64 {\n\tlet name = \"Lin\"\n\tPrintln(\"Hello, ${name}!\")\n\t0\n}" },
            { p: "Compile and run directly in memory-to-binary native mode, or emit a standalone executable:" },
            { code: "bash", title: "shell", src: "lin run hello.lin\nlin build hello.lin -o hello" },
            { callout: "tip", html: "<strong>Cross-compilation out of the box:</strong> Pass <code>--target linux-x64</code>, <code>--target windows-x64</code>, <code>--target aarch64-macos</code>, or <code>--target wasm32-wasi</code> from any host OS — no cross-linker required." }
          ]
        },
        {
          id: "project-layout",
          h: "Packages & Workspaces (lin.toml)",
          blocks: [
            { p: "Initialize a structured package with <code>lin init</code>. A package is described by <code>lin.toml</code>:" },
            { code: "toml", title: "lin.toml", src: "[package]\nname = \"myapp\"\nversion = \"0.1.0\"\n\n[dependencies]\n# Local path or Git dependency (locked in lin.lock)\nutils = { path = \"../utils\" }" },
            { p: "For multi-package repositories, define a <code>[workspace]</code> manifest in the root directory. Running <code>lin test</code> at the root automatically discovers and tests all workspace members in parallel." },
            { code: "toml", title: "lin.toml (workspace)", src: "[workspace]\nmembers = [\"core\", \"server\", \"cli\"]" }
          ]
        }
      ]
    },
    zh: {
      title: "快速开始",
      lead: "安装零外部依赖的 Lin 工具链，运行第一个纯原生程序，并用 lin.toml 组织多包工程。",
      sections: [
        {
          id: "install",
          h: "下载与安装",
          blocks: [
            { p: "Lin 提供零外部 C 编译器/链接器依赖的原生压缩包，直接从 <a href=\"https://github.com/mogud/lin/releases/latest\" target=\"_blank\" rel=\"noopener\">GitHub Releases</a> 下载对应平台版本：" },
            { ul: [
              "<strong>Windows x86_64</strong>：<code>lin-0.4.0-windows-x86_64.zip</code>",
              "<strong>Linux x86_64</strong>：<code>lin-0.4.0-linux-x86_64.tar.gz</code>",
              "<strong>macOS ARM64</strong>：<code>lin-0.4.0-macos-aarch64.tar.gz</code>",
              "<strong>VS Code 插件</strong>：<code>lin-0.4.0-vscode.vsix</code>"
            ]},
            { p: "解压后将 <code>bin/</code> 目录加入环境变量 <code>PATH</code>，即可验证安装：" },
            { code: "bash", title: "shell", src: "lin --version\n# lin 0.4.0" }
          ]
        },
        {
          id: "hello-world",
          h: "第一个原生程序",
          blocks: [
            { p: "新建 <code>hello.lin</code>。Lin 使用 <code>fun</code> 声明函数，行尾无需分号，函数体末尾表达式会自动作为返回值。" },
            { code: "lin", title: "hello.lin", src: "pub fun Main() -> I64 {\n\tlet name = \"Lin\"\n\tPrintln(\"Hello, ${name}!\")\n\t0\n}" },
            { p: "直接运行或编译为独立原生可执行文件：" },
            { code: "bash", title: "shell", src: "lin run hello.lin\nlin build hello.lin -o hello" },
            { callout: "tip", html: "<strong>开箱即用交叉编译：</strong> 在任意宿主机上直接通过 <code>--target linux-x64</code>、<code>--target windows-x64</code>、<code>--target aarch64-macos</code> 或 <code>--target wasm32-wasi</code> 输出目标二进制，无需配置外部交叉链接器。" }
          ]
        },
        {
          id: "project-layout",
          h: "包管理与工作区（lin.toml）",
          blocks: [
            { p: "使用 <code>lin init</code> 创建工程，通过 <code>lin.toml</code> 声明包信息与依赖：" },
            { code: "toml", title: "lin.toml", src: "[package]\nname = \"myapp\"\nversion = \"0.1.0\"\n\n[dependencies]\n# 支持本地路径或 Git 远端依赖（自动写入 lin.lock 锁定）\nutils = { path = \"../utils\" }" },
            { p: "大型仓库可以在根目录配置 <code>[workspace]</code>，在根目录执行 <code>lin test</code> 会自动并行调度所有子包测试：" },
            { code: "toml", title: "lin.toml (workspace)", src: "[workspace]\nmembers = [\"core\", \"server\", \"cli\"]" }
          ]
        }
      ]
    }
  },
  {
    id: "language-basics",
    num: "02",
    en: {
      title: "Language Basics",
      lead: "Bindings, primitive types, built-in collections, control flow, and functions.",
      sections: [
        {
          id: "bindings",
          h: "Variables & Constants",
          blocks: [
            { p: "Lin distinguishes immutable bindings (<code>let</code>), mutable variables (<code>var</code>), and compile-time constants (<code>const</code>)." },
            { code: "lin", title: "bindings.lin", src: "const MAX_RETRY: I64 = 3\n\nfun Demo() {\n\tlet lang = \"Lin\"     // immutable, type inferred as String\n\tvar count: I64 = 0   // mutable\n\tcount += 1\n\tPrintln(\"${lang}: ${count}/${MAX_RETRY}\")\n}" },
            { callout: "note", html: "<strong>Module-level mutable globals:</strong> Safe business code cannot declare top-level <code>var</code>. Pass state explicitly or wrap shared state in <code>Mutex[T]</code>; low-level code must opt in with <code>unsafe var</code>." }
          ]
        },
        {
          id: "scalars-collections",
          h: "Primitive Types & Collections",
          blocks: [
            { table: [
              ["Category", "Types"],
              ["Signed Integers", "<code>I8</code>, <code>I16</code>, <code>I32</code>, <code>I64</code>, <code>ISize</code>"],
              ["Unsigned Integers", "<code>U8</code>, <code>U16</code>, <code>U32</code>, <code>U64</code>, <code>USize</code>"],
              ["Floats & Others", "<code>F32</code>, <code>F64</code>, <code>Bool</code>, <code>Char</code>, <code>String</code>, <code>Unit</code>"],
              ["Collections", "<code>List[T]</code>, <code>Map[K, V]</code>, <code>Set[T]</code>, <code>Array[T, N]</code>, <code>Slice[T]</code>"]
            ]},
            { code: "lin", title: "collections.lin", src: "let nums = [10, 20, 30]\nlet emptyList: List[I64] = []\n\nlet scores = [\"alice\": 95, \"bob\": 88]\nlet emptyMap: Map[String, I64] = [:]\n\nlet tags: Set[String] = []\ntags.Add(\"native\")\n\n// Fixed stack array & zero-copy slice\nvar buf: Array[I64, 4] = [1, 2, 3, 4]\nlet mid = buf[1..3]  // Slice[I64] (non-escaping)" }
          ]
        },
        {
          id: "control-flow",
          h: "Control Flow & Functions",
          blocks: [
            { p: "<code>if</code> and <code>match</code> are expressions. Lin uses a single unified <code>for</code> keyword for while-style loops and iterator loops, with optional labels (<code>outer: for</code>)." },
            { code: "lin", title: "control_flow.lin", src: "fun Clamp(x: I64, lo: I64, hi: I64) -> I64 {\n\tif x < lo { lo } else if x > hi { hi } else { x }\n}\n\nfun Bump(var x: I64, delta: I64) {\n\tx += delta  // pass-by-mutable-reference (`var` at both def & call)\n}\n\nfun LoopDemo() {\n\tvar v = 10\n\tBump(var v, 5)\n\tfor item in [1, 2, 3] {\n\t\tPrintln(\"item=${item}\")\n\t}\n}" }
          ]
        }
      ]
    },
    zh: {
      title: "语言基础",
      lead: "掌握变量绑定、基础标量、内建集合、控制流与函数参数约定。",
      sections: [
        {
          id: "bindings",
          h: "变量与常量",
          blocks: [
            { p: "Lin 明确区分只读绑定（<code>let</code>）、可变变量（<code>var</code>）与编译期常量（<code>const</code>）。" },
            { code: "lin", title: "bindings.lin", src: "const MAX_RETRY: I64 = 3\n\nfun Demo() {\n\tlet lang = \"Lin\"     // 只读，类型自动推断为 String\n\tvar count: I64 = 0   // 可变\n\tcount += 1\n\tPrintln(\"${lang}: ${count}/${MAX_RETRY}\")\n}" },
            { callout: "note", html: "<strong>全局可变状态约束：</strong> 安全业务代码禁止直接声明模块级 <code>var</code>，请通过显式传参或 <code>Mutex[T]</code> 管理共享状态；仅底层代码允许使用 <code>unsafe var</code>。" }
          ]
        },
        {
          id: "scalars-collections",
          h: "基础类型与内建集合",
          blocks: [
            { table: [
              ["类别", "类型"],
              ["有符号整数", "<code>I8</code>, <code>I16</code>, <code>I32</code>, <code>I64</code>, <code>ISize</code>"],
              ["无符号整数", "<code>U8</code>, <code>U16</code>, <code>U32</code>, <code>U64</code>, <code>USize</code>"],
              ["浮点与其他", "<code>F32</code>, <code>F64</code>, <code>Bool</code>, <code>Char</code>, <code>String</code>, <code>Unit</code>"],
              ["集合与视图", "<code>List[T]</code>, <code>Map[K, V]</code>, <code>Set[T]</code>, <code>Array[T, N]</code>, <code>Slice[T]</code>"]
            ]},
            { code: "lin", title: "collections.lin", src: "let nums = [10, 20, 30]\nlet emptyList: List[I64] = []\n\nlet scores = [\"alice\": 95, \"bob\": 88]\nlet emptyMap: Map[String, I64] = [:]\n\nlet tags: Set[String] = []\ntags.Add(\"native\")\n\n// 定长栈数组与零拷贝切片（受静态不逃逸校验保护）\nvar buf: Array[I64, 4] = [1, 2, 3, 4]\nlet mid = buf[1..3]" }
          ]
        },
        {
          id: "control-flow",
          h: "控制流与函数",
          blocks: [
            { p: "<code>if</code> 与 <code>match</code> 都是表达式。Lin 统一使用 <code>for</code> 表达条件循环与集合遍历，并支持带标签跳转（<code>outer: for</code>）。" },
            { code: "lin", title: "control_flow.lin", src: "fun Clamp(x: I64, lo: I64, hi: I64) -> I64 {\n\tif x < lo { lo } else if x > hi { hi } else { x }\n}\n\nfun Bump(var x: I64, delta: I64) {\n\tx += delta  // 可变引用传参（定义处与调用处均显式写 var）\n}\n\nfun LoopDemo() {\n\tvar v = 10\n\tBump(var v, 5)\n\tfor item in [1, 2, 3] {\n\t\tPrintln(\"item=${item}\")\n\t}\n}" }
          ]
        }
      ]
    }
  },
  {
    id: "types-and-errors",
    num: "03",
    en: {
      title: "Types & Error Handling",
      lead: "Value structs vs. GC-managed box pointers, algebraic enums with exhaustive match, nullable ?T, error flows T ! E, and defer.",
      sections: [
        {
          id: "structs-box",
          h: "Value Structs & Heap `box`",
          blocks: [
            { p: "Structs in Lin are <strong>value types</strong> by default — small structs live on the stack and copy cleanly. When you need a shared or recursive heap object managed by Lin's concurrent GC, allocate it explicitly with <code>box</code> to obtain a managed pointer <code>*T</code>." },
            { code: "lin", title: "structs.lin", src: "struct Point {\n\tpub x: I64\n\tpub y: I64 = 0  // default field value\n}\n\nstruct Node {\n\tpub val: I64\n\tpub next: ?*Node\n}\n\nfun Demo() {\n\tlet a = Point{ x: 10 }\n\tlet b: Point = .{ x: 20; y: 30 }  // target-typed literal\n\tlet head = box Node{ val: a.x + b.y; next: .None }\n\tPrintln(\"head=${head.val}\")       // auto-deref on field access\n}" }
          ]
        },
        {
          id: "enums-match",
          h: "Algebraic Enums & Exhaustive Match",
          blocks: [
            { p: "<code>enum</code> supports rich tagged unions (ADTs) as well as integer-backed enums (<code>enum Color(U8)</code>). Every <code>match</code> is checked for exhaustiveness at compile time and supports <code>|</code> alternatives and <code>if</code> guards." },
            { code: "lin", title: "match.lin", src: "enum Shape {\n\tCircle(F64)\n\tRect(F64, F64)\n\tEmpty\n}\n\nfun Area(s: Shape) -> F64 {\n\tmatch s {\n\t\t.Circle(r) if r > 0.0 => 3.14159 * r * r\n\t\t.Rect(w, h) => w * h\n\t\t.Circle(_) | .Empty => 0.0\n\t}\n}" }
          ]
        },
        {
          id: "option-result-defer",
          h: "Nullable `?T`, Error Flow `T ! E`, and `defer`",
          blocks: [
            { p: "Lin has no null-pointer exceptions and no hidden exceptions. Absence is modeled with <code>?T</code> (<code>Option[T]</code>) and recoverable failures with <code>T ! E</code> (<code>Result[T, E]</code>)." },
            { code: "lin", title: "errors.lin", src: "import std.fs\n\nfun LoadConfig(path: ?String) -> String ! String {\n\tlet p = path ?? \"config.toml\"          // default fallback\n\tvar f = try fs.File.Open(p, \"rb\")      // early-return on .Err\n\tdefer f.Close()                        // guaranteed cleanup on scope exit\n\tlet text = try f.ReadAll()\n\t.Ok(text)\n}" },
            { callout: "tip", html: "<strong>Zero-friction ergonomics:</strong> Use <code>?.</code> for optional chaining, <code>??</code> for fallback values, <code>if let .Some(v) = opt</code> for conditional unwrapping, and <code>try</code> to propagate errors." }
          ]
        }
      ]
    },
    zh: {
      title: "类型与错误处理",
      lead: "深入理解值语义 struct 与托管堆 box、代数枚举与穷尽 match、可空 ?T、错误流 T ! E 与 defer 资源清理。",
      sections: [
        {
          id: "structs-box",
          h: "值结构体与 `box` 托管堆分配",
          blocks: [
            { p: "Lin 的结构体默认采用<strong>值语义</strong>，小对象直接放栈上拷贝，无需 GC 介入；需要共享引用或递归数据结构时，显式使用 <code>box</code> 在并发三色 GC 堆上分配并获得托管指针 <code>*T</code>。" },
            { code: "lin", title: "structs.lin", src: "struct Point {\n\tpub x: I64\n\tpub y: I64 = 0  // 支持字段默认值\n}\n\nstruct Node {\n\tpub val: I64\n\tpub next: ?*Node\n}\n\nfun Demo() {\n\tlet a = Point{ x: 10 }\n\tlet b: Point = .{ x: 20; y: 30 }  // 目标类型推断字面量\n\tlet head = box Node{ val: a.x + b.y; next: .None }\n\tPrintln(\"head=${head.val}\")       // 字段访问自动解引用\n}" }
          ]
        },
        {
          id: "enums-match",
          h: "代数枚举与穷尽匹配",
          blocks: [
            { p: "<code>enum</code> 既支持携带载荷的代数数据类型（ADT），也支持指定底层整数的枚举（<code>enum Color(U8)</code>）。<code>match</code> 在编译期强制穷尽性检查，并支持 <code>|</code> 多分支合并与 <code>if</code> 守卫条件。" },
            { code: "lin", title: "match.lin", src: "enum Shape {\n\tCircle(F64)\n\tRect(F64, F64)\n\tEmpty\n}\n\nfun Area(s: Shape) -> F64 {\n\tmatch s {\n\t\t.Circle(r) if r > 0.0 => 3.14159 * r * r\n\t\t.Rect(w, h) => w * h\n\t\t.Circle(_) | .Empty => 0.0\n\t}\n}" }
          ]
        },
        {
          id: "option-result-defer",
          h: "可空 `?T`、错误流 `T ! E` 与 `defer`",
          blocks: [
            { p: "Lin 没有空指针异常也没有隐式异常机制：空值统一由 <code>?T</code>（<code>Option[T]</code>）表达，可恢复错误统一由 <code>T ! E</code>（<code>Result[T, E]</code>）表达。" },
            { code: "lin", title: "errors.lin", src: "import std.fs\n\nfun LoadConfig(path: ?String) -> String ! String {\n\tlet p = path ?? \"config.toml\"          // 空值兜底\n\tvar f = try fs.File.Open(p, \"rb\")      // 遇 .Err 自动早退传播\n\tdefer f.Close()                        // 离开作用域必执行清理\n\tlet text = try f.ReadAll()\n\t.Ok(text)\n}" },
            { callout: "tip", html: "<strong>高频组合技：</strong> <code>?.</code> 可选链访问、<code>??</code> 默认值兜底、<code>if let .Some(v) = opt</code> 模式解包、<code>try</code> 错误传播，一条直线写完不嵌套。" }
          ]
        }
      ]
    }
  },
  {
    id: "generics-and-traits",
    num: "04",
    en: {
      title: "Generics, Traits & Closures",
      lead: "Declaration-site generics [T], trait implementations with def, dynamic dispatch via dyn Trait, and trailing lambdas.",
      sections: [
        {
          id: "traits-def",
          h: "Traits & `def` Blocks",
          blocks: [
            { p: "Lin has no class inheritance. Behavior is attached cleanly through <code>def Type</code> blocks and shared interfaces via <code>trait</code> + <code>def Type: Trait</code>." },
            { code: "lin", title: "traits.lin", src: "trait Summary {\n\tfun Title(self) -> String\n\tfun Banner(self) -> String { \"[ \" + self.Title() + \" ]\" } // default method\n}\n\nstruct Article {\n\tpub title: String\n}\n\ndef Article: Summary {\n\tpub fun Title(self) -> String { self.title }\n}\n\nfun PrintSummary[T](item: T) where T: Summary {\n\tPrintln(item.Banner())\n}" }
          ]
        },
        {
          id: "generics-dyn",
          h: "Declaration-Site Generics & `dyn Trait`",
          blocks: [
            { p: "Generics in Lin are <strong>invariant</strong> and type-checked once at their declaration site — giving fast compile times and clear error messages. When you need heterogeneous collections, box values as <code>dyn Trait</code>." },
            { code: "lin", title: "generics.lin", src: "struct Pair[A, B] {\n\tpub first: A\n\tpub second: B\n}\n\ndef[A, B] Pair[A, B] {\n\tpub fun Swap(self) -> Pair[B, A] {\n\t\tPair[B, A]{ first: self.second; second: self.first }\n\t}\n}" }
          ]
        },
        {
          id: "closures",
          h: "Closures & Trailing Lambdas",
          blocks: [
            { p: "Closures automatically capture variables from enclosing scopes. When the last parameter of a function is a closure, you can pass it outside the parentheses as a trailing lambda." },
            { code: "lin", title: "closures.lin", src: "fun WithRetry(times: I64, body: (I64) -> Bool) {\n\tvar i = 0\n\tfor i < times {\n\t\tif body(i) { return }\n\t\ti += 1\n\t}\n}\n\nfun Demo() {\n\tWithRetry(3) { attempt =>\n\t\tPrintln(\"try #${attempt}\")\n\t\tattempt == 2\n\t}\n}" }
          ]
        }
      ]
    },
    zh: {
      title: "泛型、Trait 与闭包",
      lead: "声明处单次检查的 [T] 泛型、def 方法与 Trait 实现、dyn Trait 动态派发与 trailing lambda。",
      sections: [
        {
          id: "traits-def",
          h: "Trait 与 `def` 实现块",
          blocks: [
            { p: "Lin 不引入类继承体系：类型方法通过 <code>def Type</code> 组织，接口约束与多态通过 <code>trait</code> 与 <code>def Type: Trait</code> 实现（支持默认方法）。" },
            { code: "lin", title: "traits.lin", src: "trait Summary {\n\tfun Title(self) -> String\n\tfun Banner(self) -> String { \"[ \" + self.Title() + \" ]\" } // 默认方法\n}\n\nstruct Article {\n\tpub title: String\n}\n\ndef Article: Summary {\n\tpub fun Title(self) -> String { self.title }\n}\n\nfun PrintSummary[T](item: T) where T: Summary {\n\tPrintln(item.Banner())\n}" }
          ]
        },
        {
          id: "generics-dyn",
          h: "声明处泛型与 `dyn Trait`",
          blocks: [
            { p: "Lin 泛型默认 100% 不变（Invariant）并在声明处完成单次类型检查，既保持极快编译速度，又避免实例化处冗长难懂的模板报错。需要异构集合时可使用 <code>dyn Trait</code>。" },
            { code: "lin", title: "generics.lin", src: "struct Pair[A, B] {\n\tpub first: A\n\tpub second: B\n}\n\ndef[A, B] Pair[A, B] {\n\tpub fun Swap(self) -> Pair[B, A] {\n\t\tPair[B, A]{ first: self.second; second: self.first }\n\t}\n}" }
          ]
        },
        {
          id: "closures",
          h: "闭包与 Trailing Lambda",
          blocks: [
            { p: "闭包自动捕获外层变量；当函数的最后一个参数为闭包时，可直接写在圆括号外作为 trailing lambda，非常适合测试、基准测试与 DSL 风格回调。" },
            { code: "lin", title: "closures.lin", src: "fun WithRetry(times: I64, body: (I64) -> Bool) {\n\tvar i = 0\n\tfor i < times {\n\t\tif body(i) { return }\n\t\ti += 1\n\t}\n}\n\nfun Demo() {\n\tWithRetry(3) { attempt =>\n\t\tPrintln(\"try #${attempt}\")\n\t\tattempt == 2\n\t}\n}" }
          ]
        }
      ]
    }
  },
  {
    id: "concurrency",
    num: "05",
    en: {
      title: "Concurrency & Async I/O",
      lead: "M:N lightweight coroutines with spawn, typed Channels, multi-way select, Mutex[T], and integrated async Netpoller.",
      sections: [
        {
          id: "spawn-channel",
          h: "Coroutines (`spawn`) & Channels",
          blocks: [
            { p: "Lin's native runtime ships an M:N work-stealing coroutine scheduler. Launch concurrent tasks with <code>spawn</code> (returning <code>Task[T]</code>) and communicate safely via typed <code>Channel[T]</code>." },
            { code: "lin", title: "channels.lin", src: "fun Worker(tx: Sender[String], label: String) {\n\tdefer Println(\"done: ${label}\")\n\t_ = tx <- \"hello from ${label}\"\n}\n\npub fun Main() -> I64 {\n\tlet .(tx1, rx1) = Channel[String].New(1).Split()\n\tlet .(tx2, rx2) = Channel[String].New(1).Split()\n\tlet t1 = spawn Worker(tx1, \"A\")\n\tlet t2 = spawn Worker(tx2, \"B\")\n\tlet first = select {\n\t\tlet msg = <-rx1 { msg ?? \"closed\" }\n\t\tlet msg = <-rx2 { msg ?? \"closed\" }\n\t}\n\tPrintln(\"picked: ${first}\")\n\t_ = t1.Join()\n\t_ = t2.Join()\n\t0\n}" }
          ]
        },
        {
          id: "mutex-sync",
          h: "Shared State (`Mutex[T]`, `Once[T]`, `Lazy[T]`)",
          blocks: [
            { p: "<code>Mutex[T]</code> owns the protected value directly, preventing accidental unlocked access. For one-time thread-safe initialization, use <code>std.sync.Once[T]</code> and <code>std.sync.Lazy[T]</code>." },
            { code: "lin", title: "mutex.lin", src: "import std.sync\n\nfun Demo() {\n\tlet counter = Mutex[I64].New(0)\n\tlet t1 = spawn { counter.With((v) => { *v += 10 }); 0 }\n\tlet t2 = spawn { counter.With((v) => { *v += 32 }); 0 }\n\t_ = t1.Join()\n\t_ = t2.Join()\n\tPrintln(\"total=${counter.Get()}\") // 42\n}" }
          ]
        },
        {
          id: "net-timers",
          h: "Timers & Async Networking (`std.net`)",
          blocks: [
            { p: "<code>std.time.SleepMillis</code> and <code>std.net</code> (`TcpListener`, `TcpStream`) integrate directly with the runtime's async Netpoller (<code>IOCP</code> on Windows, <code>epoll</code> on Linux, <code>kqueue</code> on macOS) — parking only the coroutine without blocking OS worker threads." },
            { code: "lin", title: "tcp_echo.lin", src: "import std.net\n\nfun Serve() -> Unit ! String {\n\tvar ln = try net.TcpListener.Listen(\"127.0.0.1\", 0)\n\tdefer ln.Close()\n\tPrintln(\"listening on port ${ln.Port()}\")\n\tvar conn = try ln.Accept()\n\tdefer conn.Close()\n\tlet msg = try conn.Recv(1024)\n\t_ = try conn.Send(msg)\n\t.Ok(())\n}" }
          ]
        }
      ]
    },
    zh: {
      title: "并发编程与异步 I/O",
      lead: "内置 M:N 轻量协程调度、类型化 Channel 与多路 select、数据绑定式 Mutex[T] 与跨平台异步 Netpoller。",
      sections: [
        {
          id: "spawn-channel",
          h: "协程（`spawn`）、通道与 `select`",
          blocks: [
            { p: "Lin 运行时内置工作窃取 M:N 协程调度器。使用 <code>spawn</code> 启动轻量并发任务（返回 <code>Task[T]</code>），并通过类型化 <code>Channel[T]</code> 与 <code>select</code> 安全通信。" },
            { code: "lin", title: "channels.lin", src: "fun Worker(tx: Sender[String], label: String) {\n\tdefer Println(\"done: ${label}\")\n\t_ = tx <- \"hello from ${label}\"\n}\n\npub fun Main() -> I64 {\n\tlet .(tx1, rx1) = Channel[String].New(1).Split()\n\tlet .(tx2, rx2) = Channel[String].New(1).Split()\n\tlet t1 = spawn Worker(tx1, \"A\")\n\tlet t2 = spawn Worker(tx2, \"B\")\n\tlet first = select {\n\t\tlet msg = <-rx1 { msg ?? \"closed\" }\n\t\tlet msg = <-rx2 { msg ?? \"closed\" }\n\t}\n\tPrintln(\"picked: ${first}\")\n\t_ = t1.Join()\n\t_ = t2.Join()\n\t0\n}" }
          ]
        },
        {
          id: "mutex-sync",
          h: "共享状态（`Mutex[T]` / `Once[T]` / `Lazy[T]`）",
          blocks: [
            { p: "<code>Mutex[T]</code> 直接包裹受保护的数据，从语法上杜绝忘记加锁的访问；线程安全的一次性惰性初始化可使用 <code>std.sync.Once[T]</code> 与 <code>Lazy[T]</code>。" },
            { code: "lin", title: "mutex.lin", src: "import std.sync\n\nfun Demo() {\n\tlet counter = Mutex[I64].New(0)\n\tlet t1 = spawn { counter.With((v) => { *v += 10 }); 0 }\n\tlet t2 = spawn { counter.With((v) => { *v += 32 }); 0 }\n\t_ = t1.Join()\n\t_ = t2.Join()\n\tPrintln(\"total=${counter.Get()}\") // 42\n}" }
          ]
        },
        {
          id: "net-timers",
          h: "定时器与异步网络（`std.net`）",
          blocks: [
            { p: "<code>std.time.SleepMillis</code> 与 <code>std.net</code>（<code>TcpListener</code> / <code>TcpStream</code>）原生接入运行时异步 Netpoller（Windows <code>IOCP</code>、Linux <code>epoll</code>、macOS <code>kqueue</code>），等待 I/O 时仅挂起当前协程，不阻塞底层 OS 线程。" },
            { code: "lin", title: "tcp_echo.lin", src: "import std.net\n\nfun Serve() -> Unit ! String {\n\tvar ln = try net.TcpListener.Listen(\"127.0.0.1\", 0)\n\tdefer ln.Close()\n\tPrintln(\"listening on port ${ln.Port()}\")\n\tvar conn = try ln.Accept()\n\tdefer conn.Close()\n\tlet msg = try conn.Recv(1024)\n\t_ = try conn.Send(msg)\n\t.Ok(())\n}" }
          ]
        }
      ]
    }
  },
  {
    id: "unsafe-and-interop",
    num: "06",
    en: {
      title: "Unsafe, FFI & 0-GC Core",
      lead: "Explicit low-level escape hatches: RawPtr[T], pin, @NoGC / @file:NoGC, C FFI with @Extern/@ReprC, shared libraries, and core.math.",
      sections: [
        {
          id: "rawptr-unsafe",
          h: "`unsafe`, `RawPtr[T]` & Volatile Access",
          blocks: [
            { p: "All unchecked memory operations are isolated inside <code>unsafe { ... }</code> blocks. Inside <code>unsafe</code>, you can cast raw pointers and addresses using <code>as</code>, advance typed pointers with scaled <code>+=</code> / <code>-=</code>, and perform MMIO/hardware-safe <code>VolatileRead</code> / <code>VolatileWrite</code>." },
            { code: "lin", title: "unsafe_ptr.lin", src: "@NoGC\nfun SumRaw(p: RawPtr[I64], n: I64) -> I64 {\n\tvar acc: I64 = 0\n\tvar cur = p\n\tvar i: I64 = 0\n\tunsafe {\n\t\tfor i < n {\n\t\t\tacc += *cur\n\t\t\tcur += 1   // scaled by SizeOf[I64]()\n\t\t\ti += 1\n\t\t}\n\t\tlet addr = cur as USize\n\t\tlet back = addr as RawPtr[U8]\n\t\t_ = back\n\t}\n\tacc\n}" }
          ]
        },
        {
          id: "ffi-shared",
          h: "C FFI (`@Extern`, `@ReprC`, `pin`) & Shared Libraries",
          blocks: [
            { p: "Declare external C symbols with <code>@Extern</code>, guarantee C struct layout with <code>@ReprC</code>, and pin GC-managed strings/buffers with <code>pin (val) { ... }</code> before passing raw pointers across FFI." },
            { code: "lin", title: "ffi.lin", src: "import std.ffi\n\n@ReprC\nstruct Vec2 { pub x: F64; pub y: F64 }\n\n@Export(\"lin_dot2\")\npub fun Dot2(a: Vec2, b: Vec2) -> F64 {\n\ta.x * b.x + a.y * b.y\n}" },
            { p: "Build a native dynamic library (<code>.dll</code> / <code>.so</code> / <code>.dylib</code>) with <code>--shared</code>:" },
            { code: "bash", title: "shell", src: "lin build ffi.lin --shared -o libmath.so" }
          ]
        },
        {
          id: "nogc-core",
          h: "`@file:NoGC` & Zero-GC `core` Libraries",
          blocks: [
            { p: "Add <code>@file:NoGC</code> at the top of a file to enforce at compile time that every function in the file allocates zero GC memory and never triggers GC safepoints. Combine with <code>core.math</code> and <code>std.alloc</code> (<code>ArenaAllocator</code>, <code>FixedBufferAllocator</code>, <code>PoolAllocator</code>) for deterministic frame loops." },
            { code: "lin", title: "physics.lin", src: "//! Deterministic 0-GC physics helper.\n@file:NoGC\nimport core.math\n\npub fun DampedStep(x: F64, target: F64, dt: F64) -> F64 {\n\tmath.Lerp(x, target, math.Clamp(dt * 8.0, 0.0, 1.0))\n}" }
          ]
        }
      ]
    },
    zh: {
      title: "底层、FFI 与 0-GC 核心层",
      lead: "显式隔离的底层逃生舱：RawPtr[T]、pin、@NoGC/@file:NoGC、C FFI、共享库输出与零 GC core.math。",
      sections: [
        {
          id: "rawptr-unsafe",
          h: "`unsafe`、`RawPtr[T]` 与 Volatile 读写",
          blocks: [
            { p: "所有裸内存操作均被显式隔离在 <code>unsafe { ... }</code> 中。在 <code>unsafe</code> 块内支持用 <code>as</code> 在裸指针与整数地址间互转、按元素步进的指针 <code>+=</code> / <code>-=</code>，以及 <code>VolatileRead</code> / <code>VolatileWrite</code>。" },
            { code: "lin", title: "unsafe_ptr.lin", src: "@NoGC\nfun SumRaw(p: RawPtr[I64], n: I64) -> I64 {\n\tvar acc: I64 = 0\n\tvar cur = p\n\tvar i: I64 = 0\n\tunsafe {\n\t\tfor i < n {\n\t\t\tacc += *cur\n\t\t\tcur += 1   // 按 SizeOf[I64]() 自动缩放步进\n\t\t\ti += 1\n\t\t}\n\t\tlet addr = cur as USize\n\t\tlet back = addr as RawPtr[U8]\n\t\t_ = back\n\t}\n\tacc\n}" }
          ]
        },
        {
          id: "ffi-shared",
          h: "C FFI（`@Extern` / `@ReprC` / `pin`）与共享库",
          blocks: [
            { p: "使用 <code>@Extern</code> 声明外部 C 符号、<code>@ReprC</code> 保证 C 结构体内存布局；向 C 函数传递托管字符串或缓冲区指针前，用 <code>pin (val) { ... }</code> 固定对象地址。" },
            { code: "lin", title: "ffi.lin", src: "import std.ffi\n\n@ReprC\nstruct Vec2 { pub x: F64; pub y: F64 }\n\n@Export(\"lin_dot2\")\npub fun Dot2(a: Vec2, b: Vec2) -> F64 {\n\ta.x * b.x + a.y * b.y\n}" },
            { p: "使用 <code>--shared</code> 直接输出三端动态库（<code>.dll</code> / <code>.so</code> / <code>.dylib</code>）：" },
            { code: "bash", title: "shell", src: "lin build ffi.lin --shared -o libmath.so" }
          ]
        },
        {
          id: "nogc-core",
          h: "`@file:NoGC` 与零 GC `core` 层",
          blocks: [
            { p: "在文件顶部声明 <code>@file:NoGC</code>，编译器会静态确保整个文件内所有函数均不触发任何 GC 分配。配合零 GC、零 OS 依赖的 <code>core.math</code> 与 <code>std.alloc</code>（<code>ArenaAllocator</code> / <code>FixedBufferAllocator</code> / <code>PoolAllocator</code>），可写出确定性低延迟核心逻辑。" },
            { code: "lin", title: "physics.lin", src: "//! 确定性 0-GC 物理插值模块。\n@file:NoGC\nimport core.math\n\npub fun DampedStep(x: F64, target: F64, dt: F64) -> F64 {\n\tmath.Lerp(x, target, math.Clamp(dt * 8.0, 0.0, 1.0))\n}" }
          ]
        }
      ]
    }
  },
  {
    id: "toolchain-and-diagnostics",
    num: "07",
    en: {
      title: "Toolchain, Testing & Diagnostics",
      lead: "Parallel cached testing, statistical benchmarking, offline API docs, DWARF debugging, flamegraph profiling, and --race detection.",
      sections: [
        {
          id: "test-bench",
          h: "Testing (`lin test`) & Benchmarking (`lin bench`)",
          blocks: [
            { p: "Mark tests with <code>@Test</code> and benchmarks with <code>@Bench</code> (guard test-only files with <code>@file:When(BuildTarget.IS_TEST)</code>)." },
            { code: "lin", title: "math_test.lin", src: "@file:When(BuildTarget.IS_TEST)\nimport std.testing\nimport core.math\n\n@Test\nfun TestSqrt(t: *testing.Test) {\n\tt.Assert(math.Abs(math.Sqrt(9.0) - 3.0) < 1e-9)\n}\n\n@Bench\nfun BenchSqrt(b: *testing.Bench) {\n\tb.Iter { => b.Keep(math.Sqrt(12345.6789) as I64) }\n}" },
            { code: "bash", title: "shell", src: "lin test                                # parallel + content-addressed cache\nlin test std.path.TestPathIsAbs -v      # run a single test with live output\nlin bench core/math --save base.json    # save statistical benchmark baseline\nlin bench core/math --compare base.json # compare against baseline" }
          ]
        },
        {
          id: "doc-fmt-lsp",
          h: "Docs (`lin doc`), Formatter & LSP",
          blocks: [
            { p: "Write module docs with <code>//!</code> at the top of a file and declaration docs with <code>///</code>. Generate a complete offline HTML or Markdown API site in one command:" },
            { code: "bash", title: "shell", src: "lin doc core std --format html -o docs-out\nlin fmt .\nlin check . --deny-warnings" }
          ]
        },
        {
          id: "profiling-debugging",
          h: "Debugging (DWARF) & Runtime Profiling",
          blocks: [
            { p: "Lin emits standard DWARF v4 debug info natively on Windows (PE64), Linux (ELF64), and macOS (Mach-O <code>__DWARF</code>) — attach <code>gdb</code> or <code>lldb</code> directly for source breakpoints, backtraces, and local/parameter inspection." },
            { table: [
              ["Flag / Env Var", "Purpose"],
              ["<code>LIN_GCTRACE=1</code>", "Print concurrent tri-color GC pause & live heap logs to stderr"],
              ["<code>LIN_HEAPPROF=heap.folded</code>", "Record heap allocation flamegraph stacks (Brendan Gregg format)"],
              ["<code>LIN_CPUPROF=cpu.folded</code>", "Cooperative safepoint CPU sampling flamegraph (zero overhead when unset)"],
              ["<code>std.runtime.DumpTasks()</code>", "Return a live snapshot of all coroutines for deadlock diagnosis"],
              ["<code>lin test --race</code> / <code>lin run --race</code>", "Instrument shared heap/global accesses to catch unsynchronized data races"],
              ["<code>LIN_TIMING=1</code>", "Print per-phase compiler timings (sem / irLower / irOpt / codegen / link)"]
            ]},
            { code: "bash", title: "shell", src: "LIN_CPUPROF=cpu.folded ./myapp\nLIN_HEAPPROF=heap.folded LIN_GCTRACE=1 ./myapp\nlin test --race" }
          ]
        }
      ]
    },
    zh: {
      title: "工具链、测试与性能诊断",
      lead: "并行缓存测试、统计级基准测试、离线 API 文档、原生 DWARF 调试、火焰图剖析与 --race 数据竞争检测。",
      sections: [
        {
          id: "test-bench",
          h: "单元测试（`lin test`）与基准测试（`lin bench`）",
          blocks: [
            { p: "使用 <code>@Test</code> 声明测试用例、<code>@Bench</code> 声明基准测试（纯测试文件顶部加 <code>@file:When(BuildTarget.IS_TEST)</code> 即可在正式构建中自动排除）。" },
            { code: "lin", title: "math_test.lin", src: "@file:When(BuildTarget.IS_TEST)\nimport std.testing\nimport core.math\n\n@Test\nfun TestSqrt(t: *testing.Test) {\n\tt.Assert(math.Abs(math.Sqrt(9.0) - 3.0) < 1e-9)\n}\n\n@Bench\nfun BenchSqrt(b: *testing.Bench) {\n\tb.Iter { => b.Keep(math.Sqrt(12345.6789) as I64) }\n}" },
            { code: "bash", title: "shell", src: "lin test                                # 多包并行 + 内容寻址缓存\nlin test std.path.TestPathIsAbs -v      # 点号过滤单个用例并流式输出\nlin bench core/math --save base.json    # 保存多轮统计基准基线\nlin bench core/math --compare base.json # 与历史基线对比耗时与 B/op" }
          ]
        },
        {
          id: "doc-fmt-lsp",
          h: "文档生成（`lin doc`）、格式化与检查",
          blocks: [
            { p: "在文件顶部使用 <code>//!</code> 撰写模块文档，在公开声明前使用 <code>///</code> 撰写 API 注释，一条命令生成三栏式离线 HTML 或 Markdown 文档站点：" },
            { code: "bash", title: "shell", src: "lin doc core std --format html -o docs-out\nlin fmt .\nlin check . --deny-warnings" }
          ]
        },
        {
          id: "profiling-debugging",
          h: "原生 DWARF 调试与运行时性能诊断",
          blocks: [
            { p: "Lin 三端原生直出 DWARF v4 调试信息（PE64 / ELF64 / Mach-O <code>__DWARF</code>），含源码行号、函数符号与参数/局部变量位置，可直接使用 <code>gdb</code> / <code>lldb</code> 或 VS Code 断点调试。" },
            { table: [
              ["开关 / 环境变量", "用途"],
              ["<code>LIN_GCTRACE=1</code>", "向 stderr 输出并发三色 GC 停顿耗时与存活堆统计"],
              ["<code>LIN_HEAPPROF=heap.folded</code>", "输出 Brendan Gregg 折叠栈格式的堆分配火焰图数据"],
              ["<code>LIN_CPUPROF=cpu.folded</code>", "基于安全点的零外部依赖 CPU 采样火焰图（未开启零开销）"],
              ["<code>std.runtime.DumpTasks()</code>", "运行时导出全部存活协程状态与栈地址快照，辅助排查死锁"],
              ["<code>lin test --race</code> / <code>lin run --race</code>", "开启共享堆/全局读写插桩，捕获无同步并发数据竞争"],
              ["<code>LIN_TIMING=1</code>", "打印编译器各阶段耗时（sem / irLower / irOpt / codegen / link）"]
            ]},
            { code: "bash", title: "shell", src: "LIN_CPUPROF=cpu.folded ./myapp\nLIN_HEAPPROF=heap.folded LIN_GCTRACE=1 ./myapp\nlin test --race" }
          ]
        }
      ]
    }
  }
];
