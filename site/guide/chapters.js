import { installers, repo } from "../site.js";
import { contract, original, corrected, compareProgress, verifyCommand, failed } from "../contract-example.js";
import * as language from "./language.js";
import { libraries, tasks, coordination, globals, http } from "./libraries.js";
import { projects } from "./projects.js";
import { tooling, properties, fuzzing, coverage, snapshots, profiles, agentFlow, specControls } from "./tooling.js";
import { environment, pointers, ffi, layout, assembly, runtime, lsp, targets, patchLimits } from "./systems.js";
import { commands, overview } from "./commands.js";
import { example, p, related, topic } from "./topic.js";

const mcpConfig = `{
  "mcpServers": {
    "lin": {
      "command": "lin",
      "args": ["mcp"]
    }
  }
}`;

const initProgress = "lin init --lib progress\ncd progress";
const lockProgress = "lin spec check\nlin spec lock";
const failure = JSON.stringify(failed.results[1].counterexample, null, 2);

const loadPatch = `import std.hot

pub fun Main() -> I64 {
    hot.OnReload((rep: hot.Report) => {
        Println("Patch #\${rep.patchId}")
    })
    match hot.LoadPatchFile("fix_v1.lbc") {
        .Ok(_) => 0
        .Err(err) => {
            Println(err.ToString())
            1
        }
    }
}`;
const selectExample = `pub fun Main() -> I64 {
    let first = Channel[String].New(1)
    let second = Channel[String].New(1)
    match first <- "hello" {
        .Ok(_) => {}
        .Err(_) => return 1
    }
    select {
        let msg = <-first {
            Println("A: \${msg ?? "closed"}")
        }
        let msg = <-second {
            Println("B: \${msg ?? "closed"}")
        }
        _ { Println("no messages") }
    }
    0
}`;

const tryLin = topic("what-is-lin", "在浏览器里试一试", "Try Lin in your browser",
  p('Lin 是一门静态类型的编程语言，编译器本身也用 Lin 编写。点击「运行」查看结果，再把 `count` 改成 `4`，观察下一次输出。',
    'Lin is a statically typed language with a compiler written in Lin. Run the program, change `count` to `4` and see how the output changes.'),
  example("lin", "price.lin", `pub fun Main() -> I64 {
    let count = 3
    let price = 8
    Println("Total: \${count * price}")
    0
}`),
  p('第一次运行输出 `Total: 24`。`let` 绑定一个值，`${...}` 把表达式的结果放入字符串。想边学边写，可以从<a href="../tour/index.html#hello">互动教程第一课</a>开始。要创建项目、运行测试或访问本地文件，请先安装工具链。',
    'The first run prints `Total: 24`. `let` binds a value, and `${...}` inserts an expression’s result into the string. Continue with <a href="../tour/index.html#hello">the first Tour lesson</a> for guided practice. Install the toolchain to create a project, run tests or work with local files.'),
  p('已有项目时，可直接查看<a href="#projects">依赖配置</a>、<a href="#targets">构建目标</a>或<a href="#ai-tools/mcp">接入 AI 助手</a>。`lin mcp` 可以独立查询和检查项目，团队还可选用<a href="#ai-tools/contract">契约验证</a>。',
    'Already working on a project? Jump to <a href="#projects">dependencies</a>, <a href="#targets">build targets</a> or <a href="#ai-tools/mcp">connecting an AI assistant</a>. `lin mcp` can inspect and check projects on its own. Teams can also opt into <a href="#ai-tools/contract">contract verification</a>.'));

const firstProject = topic("hello-world", "创建、运行和测试第一个项目", "Create, run and test your first project",
  p("在终端创建应用。`lin init` 写入包清单 `lin.toml`、入口文件 `src/main.lin` 和对应的测试 `src/main_test.lin`。",
    "Create an application in your terminal. `lin init` writes a manifest (`lin.toml`), an entry file (`src/main.lin`) and a test (`src/main_test.lin`)."),
  example("bash", "CLI", "lin init hello\ncd hello"),
  p("将 `src/main.lin` 改成下面的代码。保留 `Greet` 的签名和行为，模板里的测试会调用它。",
    "Replace `src/main.lin` with the code below. The generated test calls `Greet`, so we keep its signature and behavior."),
  example("lin", "src/main.lin", `pub fun Greet(who: String) -> String {
    "hello, \${who}"
}

pub fun Main() -> I64 {
    let name = "Lin"
    Println(Greet(name))
    0
}`),
  p("`Greet` 接受一个 `String` 并返回插值后的字符串。函数体末尾的表达式就是返回值。`Main` 是程序入口，`pub` 使它公开。编译器从 `\"Lin\"` 推导出 `name` 的类型。`Println` 打印一行，最后的 `0` 表示程序正常结束。",
    "`Greet` takes a `String` and returns an interpolated string. The last expression in the body supplies the return value. `Main` is the public entry point. The compiler infers the type of `name` from `\"Lin\"`. `Println` writes a line and `0` indicates success."),
  example("bash", "CLI", `lin check
lin run
lin test
lin build`),
  p("检查通过后，`lin run` 输出 `hello, Lin`。`lin test` 运行模板中的 `GreetWorks`，验证传入 `\"lin\"` 得到 `\"hello, lin\"`。构建产物是 `.lin/bin/hello`，Windows 下带 `.exe` 后缀。用 `lin build -o hello_app` 指定输出路径。",
    "After the check, `lin run` prints `hello, Lin`. `lin test` runs the generated `GreetWorks` test, which expects `\"hello, lin\"` for `\"lin\"`. The build produces `.lin/bin/hello` with an additional `.exe` suffix on Windows. Use `lin build -o hello_app` to choose a path."),
  p('接下来试试<a href="#language-basics">变量和表达式</a>，或在<a href="#vscode-debug">编辑器里调试</a>这个项目。',
    'Next, explore <a href="#language-basics">bindings and expressions</a> or <a href="#vscode-debug">debug this project in your editor</a>.'),
  related("hello", "12-1"));

export const chapters = [
  {
    id: "getting-started",
    en: {
      title: "Getting Started",
      lead: "Install the compiler, create a project and run your first Lin program.",
      sections: [
        tryLin.en,
        {
          id: "install",
          h: "Installation & PATH Setup",
          blocks: [
            { h3: "One-Line Installer (Recommended)" },
            { p: "Choose your shell. On Windows, Git Bash and Nushell start the same PowerShell installer. It installs the Windows build and updates your user PATH. In WSL, use the Linux installer." },
            { code: "bash", title: "Linux / macOS / WSL · Bash, Zsh", src: installers.unix },
            { code: "powershell", title: "Windows · PowerShell", src: installers.win },
            { code: "bash", title: "Windows · Git Bash, MSYS2", src: installers.bash },
            { code: "nu", title: "Windows · Nushell", src: installers.nu },
            { p: "Reopen your terminal and run <code>lin version</code>. Set <code>LIN_INSTALL_DIR</code> to change the default <code>~/.lin</code> folder or <code>LIN_NO_MODIFY_PATH=1</code> to manage PATH yourself." },
            { h3: "Trying a Prerelease (alpha / beta / rc)" },
            { p: `The default installers track the <code>stable</code> channel. Switch to the <code>pre</code> channel to preview the latest prerelease (<code>alpha</code> / <code>beta</code> / <code>rc</code>) published on <a href="${repo}/releases" target="_blank" rel="noopener">GitHub Releases</a>, or pin an exact tag with <code>LIN_VERSION</code>:` },
            { code: "bash", title: "Linux / macOS / WSL · pre channel", src: "curl -fsSL https://linlang-dev.github.io/lin/install.sh | LIN_CHANNEL=pre sh" },
            { code: "powershell", title: "Windows · PowerShell pre channel", src: "$env:LIN_CHANNEL = \"pre\"; irm https://linlang-dev.github.io/lin/install.ps1 | iex" },
            { code: "bash", title: "Existing Lin installation", src: "# Follow the pre channel (alpha -> beta -> rc -> stable)\nlin self update --pre\n\n# Return to the latest stable release\nlin self update stable\n\n# Or install a specific version side by side\nlin toolchain install --pre\nlin toolchain use <ver>" },
            { h3: "Manual Archive Download" },
            { p: `Prefer manual installation? Download a prebuilt archive from <a href="${repo}/releases/latest" target="_blank" rel="noopener">GitHub Releases</a>:` },
            { table: [
              ["Platform", "Archive", "Inside the archive"],
              ["Windows x86_64 / ARM64", "<code>lin-&lt;ver&gt;-windows-&lt;arch&gt;.zip</code>", "<code>bin/lin.exe</code>, <code>runtime/</code>, <code>core/</code>, <code>std/</code>"],
              ["Linux x86_64 / ARM64 / RV64 / LoongArch64", "<code>lin-&lt;ver&gt;-linux-&lt;arch&gt;.tar.gz</code>", "<code>bin/lin</code>, <code>runtime/</code>, <code>core/</code>, <code>std/</code>"],
              ["macOS ARM64", "<code>lin-&lt;ver&gt;-macos-aarch64.tar.gz</code>", "<code>bin/lin</code>, <code>runtime/</code>, <code>core/</code>, <code>std/</code>"],
              ["VS Code Extension", "<code>lin-&lt;ver&gt;-vscode.vsix</code>", "Syntax highlighting, LSP, formatter, test runner"]
            ]},
            { p: "Extract to a permanent folder keeping <code>bin/</code>, <code>runtime/</code>, <code>core/</code>, and <code>std/</code> together as siblings, add <code>bin/</code> to your <code>PATH</code>, and verify with <code>lin --version</code>." },
            { callout: "note", html: "<strong>Keep the folder intact:</strong> Do not copy <code>lin.exe</code> alone into another directory without <code>runtime/</code>, <code>core/</code>, and <code>std/</code> alongside it (unless you set <code>LIN_HOME</code>)." }
          ]
        },
        environment.en,
        firstProject.en
      ]
    },
    zh: {
      title: "快速开始",
      lead: "安装编译器，创建并运行第一个 Lin 项目。",
      sections: [
        tryLin.zh,
        {
          id: "install",
          h: "下载、安装与配置 PATH",
          blocks: [
            { h3: "一键安装脚本（推荐）" },
            { p: "按当前使用的 Shell 选择命令。Windows 上的 Git Bash 和 Nushell 都会调用 PowerShell 安装 Windows 版，并更新用户 PATH。WSL 请使用 Linux 安装命令。" },
            { code: "bash", title: "Linux / macOS / WSL · Bash、Zsh", src: installers.unix },
            { code: "powershell", title: "Windows · PowerShell", src: installers.win },
            { code: "bash", title: "Windows · Git Bash、MSYS2", src: installers.bash },
            { code: "nu", title: "Windows · Nushell", src: installers.nu },
            { p: "重新打开终端后运行 <code>lin version</code>。可通过 <code>LIN_INSTALL_DIR</code> 更改默认目录 <code>~/.lin</code>。如果希望自己配置 PATH，安装前设置 <code>LIN_NO_MODIFY_PATH=1</code>。" },
            { h3: "试用预发布版本（alpha / beta / rc）" },
            { p: `默认安装脚本始终跟踪 <code>stable</code> 稳定通道。如需试用 <a href="${repo}/releases" target="_blank" rel="noopener">GitHub Releases</a> 上的最新预发布版本（<code>alpha</code> / <code>beta</code> / <code>rc</code>），可使用 <code>pre</code> 通道；如需固定某个具体版本，可传 <code>LIN_VERSION=&lt;ver&gt;</code>：` },
            { code: "bash", title: "Linux / macOS / WSL · pre 通道", src: "curl -fsSL https://linlang-dev.github.io/lin/install.sh | LIN_CHANNEL=pre sh" },
            { code: "powershell", title: "Windows · PowerShell pre 通道", src: "$env:LIN_CHANNEL = \"pre\"; irm https://linlang-dev.github.io/lin/install.ps1 | iex" },
            { code: "bash", title: "已有 Lin 工具链更新/切换", src: "# 切换到 pre 通道（自动按 alpha -> beta -> rc -> 正式版推进）\nlin self update --pre\n\n# 切回最新稳定版\nlin self update stable\n\n# 或并存安装指定版本\nlin toolchain install --pre\nlin toolchain use <ver>" },
            { h3: "手动下载压缩包" },
            { p: `也可以前往 <a href="${repo}/releases/latest" target="_blank" rel="noopener">GitHub Releases</a> 下载对应平台的预编译压缩包：` },
            { table: [
              ["平台", "压缩包文件名", "包内结构"],
              ["Windows x86_64 / ARM64", "<code>lin-&lt;ver&gt;-windows-&lt;arch&gt;.zip</code>", "<code>bin/lin.exe</code>、<code>runtime/</code>、<code>core/</code>、<code>std/</code>"],
              ["Linux x86_64 / ARM64 / RV64 / LoongArch64", "<code>lin-&lt;ver&gt;-linux-&lt;arch&gt;.tar.gz</code>", "<code>bin/lin</code>、<code>runtime/</code>、<code>core/</code>、<code>std/</code>"],
              ["macOS ARM64", "<code>lin-&lt;ver&gt;-macos-aarch64.tar.gz</code>", "<code>bin/lin</code>、<code>runtime/</code>、<code>core/</code>、<code>std/</code>"],
              ["VS Code 插件", "<code>lin-&lt;ver&gt;-vscode.vsix</code>", "语法高亮、LSP 语言服务、格式化与测试快捷入口"]
            ]},
            { p: "解压到固定目录并保持 <code>bin/</code>、<code>runtime/</code>、<code>core/</code>、<code>std/</code> 处于同一父目录下，将 <code>bin/</code> 加入 <code>PATH</code> 后运行 <code>lin --version</code> 即可验证。" },
            { callout: "note", html: "<strong>不要单独拷贝可执行文件：</strong>请勿只把 <code>lin.exe</code> 复制到其他目录而漏掉同级的 <code>runtime/</code>、<code>core/</code> 和 <code>std/</code>（除非你手动设置了环境变量 <code>LIN_HOME</code>）。" }
          ]
        },
        environment.zh,
        firstProject.zh
      ]
    }
  },
  {
    id: "language-basics",
    en: {
      title: "Language Basics",
      lead: "Master variables, primitive types, collections, control flow, functions, and imports — with clear explanations of how Lin prevents common mistakes.",
      sections: [
        language.source.en,
        {
          id: "bindings",
          h: "Variables: let, var, and const",
          blocks: [
            { p: "Choose a binding based on reassignment and whether the value must be known at compile time." },
            { ul: [
              "Use <code>let</code> for a binding that cannot be reassigned after initialization.",
              "Use <code>var</code> for reassignment and compound operations such as <code>+=</code>.",
              "Use <code>const</code> for a compile-time constant at module or function scope. A constant expression can supply its type."
            ]},
            { code: "lin", title: "bindings.lin", src: "const MAX_RETRY = 3\nconst PI: F64 = 3.1415926535\n\npub fun Main() -> I64 {\n\tlet lang = \"Lin\"      // inferred as String (immutable)\n\tlet explicit: I64 = 42 // explicit type annotation\n\tvar count = 0          // mutable I64\n\tcount += 1\n\t// lang = \"Other\"      // compile error: cannot reassign `let`\n\tPrintln(\"${lang}: attempt ${count}/${MAX_RETRY}, pi=${PI}, id=${explicit}\")\n\t0\n}" },
            { callout: "note", html: "Modules can declare <code>let</code> and <code>const</code> at the top level. Mutable globals require <code>unsafe var</code>. Prefer explicit parameters and synchronize access to shared mutable state." },
            related("variables", "6-1")
          ]
        },
        {
          id: "scalars",
          h: "Primitive Types & Explicit Conversions",
          blocks: [
            { p: "Choose widths to match the data. Most numeric types have fixed widths. <code>ISize</code> and <code>USize</code> follow the target’s pointer width, which can be 32 or 64 bits." },
            { table: [
              ["Category", "Types", "Notes"],
              ["Signed integers", "<code>I8</code>, <code>I16</code>, <code>I32</code>, <code>I64</code>, <code>I128</code>, <code>ISize</code>", "Integer literals default to <code>I64</code> (<code>i8</code>..<code>i128</code> suffixes)"],
              ["Unsigned integers", "<code>U8</code>, <code>U16</code>, <code>U32</code>, <code>U64</code>, <code>U128</code>, <code>USize</code>", "Use <code>U8</code> for raw bytes (e.g. <code>b'A'</code>); <code>u8</code>..<code>u128</code> suffixes"],
              ["Floating point", "<code>F16</code>, <code>F32</code>, <code>F64</code>", "Float literals default to <code>F64</code> (<code>f16</code>, <code>f32</code>, <code>f64</code> suffixes)"],
              ["Logic & Text", "<code>Bool</code>, <code>Char</code>, <code>String</code>, <code>Unit</code>", "<code>String</code> is UTF-8 immutable text; <code>Unit</code> is \"no value\""]
            ]},
            { p: "Once values have concrete numeric types, adding an <code>I64</code> to an <code>F64</code> requires an explicit conversion with <code>as</code>. Check the range before narrowing to avoid losing high bits." },
            { code: "lin", title: "numbers.lin", src: "pub fun Main() -> I64 {\n\tlet apples: I64 = 5\n\tlet price: F64 = 1.5\n\tlet total: F64 = (apples as F64) * price\n\tlet byteVal: U8 = b'A'   // 65\n\tPrintln(\"total = ${total}, byte = ${byteVal}\")\n\t0\n}" },
            related("scalars", "4-2")
          ]
        },
        language.numbers.en,
        language.text.en,
        {
          id: "collections",
          h: "Built-in Collections (List, Map, Set, Array, Slice)",
          blocks: [
            { p: "These types are available through the prelude. Create a collection with a literal, then read or update its contents." },
            { code: "lin", title: "collections.lin", src: "pub fun Main() -> I64 {\n\t// 1. List[T] — growable dynamic array\n\tlet nums = [10, 20, 30]\n\tnums.Push(40)\n\tPrintln(\"first=${nums[0]}, len=${nums.Len()}\")\n\tfor n in nums {\n\t\tPrintln(\"item: ${n}\")\n\t}\n\n\t// Empty collections need a type annotation so Lin knows the element type\n\tlet empty: List[String] = []\n\tPrintln(\"empty=${empty.IsEmpty()}\")\n\n\t// 2. Map[K, V] — hash map (key -> value)\n\tlet scores = [\"alice\": 95, \"bob\": 88]\n\tscores.Set(\"carol\", 92)\n\tlet bob = scores.GetOr(\"bob\", 0)\n\tPrintln(\"bob=${bob}\")\n\tfor k, v in scores {\n\t\tPrintln(\"${k} => ${v}\")\n\t}\n\n\t// 3. Set[T] — unique values\n\tlet tags: Set[String] = Set.New()\n\ttags.Add(\"native\")\n\ttags.Add(\"native\") // duplicate ignored\n\tPrintln(\"has native? ${tags.Has(\"native\")}\")\n\n\t// 4. Array[T, N] & Slice[T] — fixed-size stack array + zero-copy view\n\tlet buf: Array[I64, 4] = [1, 2, 3, 4]\n\tlet mid = buf[1..3] // Slice[I64] viewing elements [2, 3] without copying\n\tPrintln(\"mid[0]=${mid[0]}, len=${mid.Len()}\")\n\t0\n}" },
            { callout: "tip", html: "<strong>Why can you call <code>nums.Push(40)</code> on a <code>let</code> List?</strong> <code>let</code> prevents reassigning the variable <code>nums</code> itself to a different list; the list's internal buffer is managed on the heap. Use <code>var</code> when you want to reassign the variable itself (e.g. <code>nums = otherList</code>)." },
            related("arrays", "4-6")
          ]
        },
        language.views.en,
        {
          id: "control-flow",
          h: "Control Flow & defer",
          blocks: [
            { p: "An <code>if</code> expression can produce a value. When binding the result, supply an <code>else</code> and use compatible types for all branches that return normally. Keep <code>else</code> on the same line as the preceding <code>}</code> to avoid <code>SYN014</code>." },
            { code: "lin", title: "control_flow.lin", src: "fun Classify(score: I64) -> String {\n\tif score >= 90 {\n\t\t\"A\"\n\t} else if score >= 60 {\n\t\t\"Pass\"\n\t} else {\n\t\t\"Retry\"\n\t}\n}\n\nfun Loops() {\n\t// Range loop: 0, 1, 2, 3, 4 (half-open; 5 is excluded)\n\tfor i in 0..5 {\n\t\tif i == 2 { continue }\n\t\tPrintln(\"i = ${i}\")\n\t}\n\n\t// Condition loop (replaces `while`)\n\tvar n = 3\n\tfor n > 0 {\n\t\tPrintln(\"countdown ${n}\")\n\t\tn -= 1\n\t}\n\n\t// Infinite loop with `break`\n\tvar steps = 0\n\tfor {\n\t\tsteps += 1\n\t\tif steps >= 10 { break }\n\t}\n}\n\npub fun Main() -> I64 {\n\tPrintln(Classify(80))\n\tLoops()\n\t0\n}" },
            { h3: "Run defer on function exit" },
            { p: "Each <code>defer</code> registers an action when execution reaches it. Actions run in reverse order on return or panic unwinding. Here, printed messages stand in for opening, reading and closing a file. A loop accumulates actions until the function exits. Extract one iteration into a function to clean up on each pass." },
            { code: "lin", title: "defer_demo.lin", src: "fun ProcessFile(path: String) {\n\tPrintln(\"1. open ${path}\")\n\tdefer { Println(\"3. close ${path}\") }\n\tPrintln(\"2. read contents\")\n}\n\npub fun Main() -> I64 {\n\tProcessFile(\"data.txt\")\n\t0\n}" },
            related("if-expr", "8-2")
          ]
        },
        language.loops.en,
        {
          id: "functions-imports",
          h: "Functions, Visibility & Imports",
          blocks: [
            { p: "Declare a function with <code>fun</code>. Omitting the return type gives <code>Unit</code>. Declarations are module-private by default. Use <code>internal</code> across modules of one package and <code>pub</code> across packages." },
            { code: "lin", title: "imports_demo.lin", src: "// 1. Import a module and call items via its short name (path.Path)\nimport std.path\n\n// 2. Import with a custom alias\nimport std.encoding as enc\n\n// 3. Import specific symbols directly into scope\nimport core.math { AbsI64; ClampI64 }\n\npub fun Main() -> I64 {\n\tlet p = path.Path.New(\"src\").Join(\"main.lin\").ToString()\n\tlet hex = enc.HexEncode(b\"Lin\")\n\tlet v = ClampI64(AbsI64(-42), 0, 100)\n\tPrintln(\"${p} hex=${hex}, v=${v}\")\n\t0\n}" },
            related("imports", "3-2")
          ]
        },
        language.parameters.en
      ]
    },
    zh: {
      title: "语言基础",
      lead: "从零掌握变量绑定、基本类型、内置集合、控制流、函数与模块导入，并避开新手常见误区。",
      sections: [
        language.source.zh,
        {
          id: "bindings",
          h: "变量与常量：let、var、const",
          blocks: [
            { p: "先确定名字以后是否需要重新赋值，再区分普通绑定和编译期常量。" },
            { ul: [
              "<code>let</code> 绑定一个值。初始化后不能重新赋值。",
              "<code>var</code> 允许重新赋值或使用 <code>+=</code> 等复合赋值。",
              "<code>const</code> 声明编译期常量，可在模块或函数内使用。类型可由常量表达式推导。"
            ]},
            { code: "lin", title: "bindings.lin", src: "const MAX_RETRY = 3\nconst PI: F64 = 3.1415926535\n\npub fun Main() -> I64 {\n\tlet lang = \"Lin\"       // 自动推导为 String（不可变）\n\tlet explicit: I64 = 42 // 也可以显式写出类型\n\tvar count = 0          // 可变 I64\n\tcount += 1\n\t// lang = \"Other\"      // 编译报错：let 绑定不可重新赋值\n\tPrintln(\"${lang}: 第 ${count}/${MAX_RETRY} 次尝试, pi=${PI}, id=${explicit}\")\n\t0\n}" },
            { callout: "note", html: "模块顶层可声明 <code>let</code> 和 <code>const</code>。可变全局变量要求 <code>unsafe var</code>。共享可变状态时，优先通过参数显式传递，并为并发访问选择适当的同步方式。" },
            related("variables", "6-1")
          ]
        },
        {
          id: "scalars",
          h: "基本类型与显式类型转换",
          blocks: [
            { p: "根据数据范围选择位宽。大多数数值类型的位宽固定，<code>ISize</code> 和 <code>USize</code> 随目标的指针位宽变化，可能是 32 位或 64 位。" },
            { table: [
              ["分类", "类型名", "说明"],
              ["有符号整数", "<code>I8</code>、<code>I16</code>、<code>I32</code>、<code>I64</code>、<code>I128</code>、<code>ISize</code>", "整数字面量默认为 <code>I64</code>（支持 <code>i8</code>..<code>i128</code> 后缀）"],
              ["无符号整数", "<code>U8</code>、<code>U16</code>、<code>U32</code>、<code>U64</code>、<code>U128</code>、<code>USize</code>", "单字节常用 <code>U8</code>（如 <code>b'A'</code>）；支持 <code>u8</code>..<code>u128</code> 后缀"],
              ["浮点数", "<code>F16</code>、<code>F32</code>、<code>F64</code>", "浮点字面量默认为 <code>F64</code>（支持 <code>f16</code>、<code>f32</code>、<code>f64</code> 后缀）"],
              ["逻辑与文本", "<code>Bool</code>、<code>Char</code>、<code>String</code>、<code>Unit</code>", "<code>String</code> 为不可变 UTF-8；<code>Unit</code> 表示无返回值"]
            ]},
            { p: "一旦变量有了确定的数值类型，不能直接把 <code>I64</code> 和 <code>F64</code> 相加。先用 <code>as</code> 显式转换。窄化前检查取值范围，避免丢失高位。" },
            { code: "lin", title: "numbers.lin", src: "pub fun Main() -> I64 {\n\tlet apples: I64 = 5\n\tlet price: F64 = 1.5\n\tlet total: F64 = (apples as F64) * price\n\tlet byteVal: U8 = b'A'   // 65\n\tPrintln(\"total = ${total}, byte = ${byteVal}\")\n\t0\n}" },
            related("scalars", "4-2")
          ]
        },
        language.numbers.zh,
        language.text.zh,
        {
          id: "collections",
          h: "内置集合（List、Map、Set、Array、Slice）",
          blocks: [
            { p: "下列类型来自自动引入的 prelude。这里用字面量创建集合，再逐个读取或更新。" },
            { code: "lin", title: "collections.lin", src: "pub fun Main() -> I64 {\n\t// 1. List[T] —— 动态数组\n\tlet nums = [10, 20, 30]\n\tnums.Push(40)\n\tPrintln(\"第一个=${nums[0]}, 长度=${nums.Len()}\")\n\tfor n in nums {\n\t\tPrintln(\"元素: ${n}\")\n\t}\n\n\t// 空集合需要写明元素类型，编译器才知道里面装什么\n\tlet empty: List[String] = []\n\tPrintln(\"empty=${empty.IsEmpty()}\")\n\n\t// 2. Map[K, V] —— 哈希字典（键值对）\n\tlet scores = [\"alice\": 95, \"bob\": 88]\n\tscores.Set(\"carol\", 92)\n\tlet bob = scores.GetOr(\"bob\", 0)\n\tPrintln(\"bob=${bob}\")\n\tfor k, v in scores {\n\t\tPrintln(\"${k} => ${v}\")\n\t}\n\n\t// 3. Set[T] —— 去重集合\n\tlet tags: Set[String] = Set.New()\n\ttags.Add(\"native\")\n\ttags.Add(\"native\") // 重复元素自动忽略\n\tPrintln(\"包含 native? ${tags.Has(\"native\")}\")\n\n\t// 4. Array[T, N] 与 Slice[T] —— 定长栈数组 + 零拷贝切片视图\n\tlet buf: Array[I64, 4] = [1, 2, 3, 4]\n\tlet mid = buf[1..3] // Slice[I64]，指向 [2, 3]，不产生内存拷贝\n\tPrintln(\"mid[0]=${mid[0]}, len=${mid.Len()}\")\n\t0\n}" },
            { callout: "tip", html: "<strong>新手常问：为什么 <code>let nums = [10, 20]</code> 还能调用 <code>nums.Push(30)</code>？</strong><code>let</code> 限制的是变量 <code>nums</code> 不能被重新赋值为另一个列表；列表内部元素是堆上管理的容器。只有需要 <code>nums = otherList</code> 时才需要用 <code>var</code>。" },
            related("arrays", "4-6")
          ]
        },
        language.views.zh,
        {
          id: "control-flow",
          h: "控制流与 defer 资源清理",
          blocks: [
            { p: "<code>if</code> 的分支可以产生值。要把整个表达式的结果绑定给变量，需要 <code>else</code>，并使各个能正常返回的分支类型一致。<code>else</code> 和前面的 <code>}</code> 写在同一行，换行会触发 <code>SYN014</code>。" },
            { code: "lin", title: "control_flow.lin", src: "fun Classify(score: I64) -> String {\n\tif score >= 90 {\n\t\t\"优秀\"\n\t} else if score >= 60 {\n\t\t\"及格\"\n\t} else {\n\t\t\"继续努力\"\n\t}\n}\n\nfun Loops() {\n\t// 区间遍历：0, 1, 2, 3, 4（左闭右开，不包含 5）\n\tfor i in 0..5 {\n\t\tif i == 2 { continue }\n\t\tPrintln(\"i = ${i}\")\n\t}\n\n\t// 条件循环（相当于其他语言的 while）\n\tvar n = 3\n\tfor n > 0 {\n\t\tPrintln(\"倒计时 ${n}\")\n\t\tn -= 1\n\t}\n\n\t// 无限循环配合 break\n\tvar steps = 0\n\tfor {\n\t\tsteps += 1\n\t\tif steps >= 10 { break }\n\t}\n}\n\npub fun Main() -> I64 {\n\tPrintln(Classify(80))\n\tLoops()\n\t0\n}" },
            { h3: "在函数退出时执行 defer" },
            { p: "控制流到达 <code>defer</code> 时登记一个动作。函数返回或因 <code>panic</code> 展开时，后登记的先执行。示例用打印模拟打开、读取和关闭。在循环内登记会让动作一直积累到函数退出。需要每轮清理时，把一轮工作提取成函数。" },
            { code: "lin", title: "defer_demo.lin", src: "fun ProcessFile(path: String) {\n\tPrintln(\"1. 打开 ${path}\")\n\tdefer { Println(\"3. 关闭 ${path}\") }\n\tPrintln(\"2. 读取内容\")\n}\n\npub fun Main() -> I64 {\n\tProcessFile(\"data.txt\")\n\t0\n}" },
            related("if-expr", "8-2")
          ]
        },
        language.loops.zh,
        {
          id: "functions-imports",
          h: "函数、可见性与模块导入",
          blocks: [
            { p: "用 <code>fun</code> 声明函数，省略返回类型时默认为 <code>Unit</code>。声明默认仅在当前模块内可见。需要同包跨模块访问时使用 <code>internal</code>，跨包访问使用 <code>pub</code>。" },
            { code: "lin", title: "imports_demo.lin", src: "// 1. 导入模块，默认用末段名调用（path.Path）\nimport std.path\n\n// 2. 导入并起别名\nimport std.encoding as enc\n\n// 3. 按需导入指定符号，直接裸名调用\nimport core.math { AbsI64; ClampI64 }\n\npub fun Main() -> I64 {\n\tlet p = path.Path.New(\"src\").Join(\"main.lin\").ToString()\n\tlet hex = enc.HexEncode(b\"Lin\")\n\tlet v = ClampI64(AbsI64(-42), 0, 100)\n\tPrintln(\"${p} hex=${hex}, v=${v}\")\n\t0\n}" },
            related("imports", "3-2")
          ]
        },
        language.parameters.zh
      ]
    }
  },
  {
    id: "types-errors",
    en: {
      title: "Types, values and errors",
      lead: "Build clean data models with struct, enum, and match — and eliminate null crashes and forgotten error checks with ?T and T ! E.",
      sections: [
        {
          id: "value-vs-box",
          h: "Value copies and managed references",
          blocks: [
            { p: "Predict what the two variables will contain after changing <code>x</code>. The answer depends on whether they hold a <code>Point</code> or a <code>^Point</code>." },
            { ul: [
              "Copying <code>Point</code> copies its fields. The two <code>I64</code> fields in the copy are independent. A field containing a reference or list handle still points to the same underlying object after the copy.",
              "<code>box</code> allocates a managed object and returns a <code>^Point</code>. A copy of the reference points to the same object."
            ]},
            { code: "lin", title: "value_vs_box.lin", src: "struct Point { pub x: I64; pub y: I64 }\n\npub fun Main() -> I64 {\n\t// Value copy: changing p2 does NOT affect p1\n\tlet p1 = Point{ x: 1; y: 2 }\n\tvar p2 = p1\n\tp2.x = 99\n\tPrintln(\"value: p1.x=${p1.x}, p2.x=${p2.x}\") // 1, 99\n\n\t// Heap reference (^Point): both r1 and r2 point to the same object\n\tlet r1: ^Point = box Point{ x: 1; y: 2 }\n\tlet r2 = r1\n\tr2.x = 99\n\tPrintln(\"boxed: r1.x=${r1.x}, r2.x=${r2.x}\") // 99, 99\n\t0\n}" },
            { callout: "tip", html: "The first line shows <code>1, 99</code> and the second shows <code>99, 99</code>. Start with a value. Use <code>box</code> for shared identity or recursive structures. A <code>var</code> parameter suffices when a function only needs to update its caller’s value." },
            related("value-vs-box", "4-8")
          ]
        },
        {
          id: "structs-methods",
          h: "Structs & Methods (def)",
          blocks: [
            { p: "Declare fields in a <code>struct</code> and methods in a <code>def</code> block. Write <code>self</code> for a read-only receiver and <code>var self</code> to modify the value. The <code>def</code> block provides the type. Method calls can automatically dereference one level of <code>^Counter</code>." },
            { code: "lin", title: "counter.lin", src: "pub struct Counter {\n\tpub label: String\n\tpub value: I64\n}\n\ndef Counter {\n\tpub fun New(label: String) -> ^Counter {\n\t\tbox Counter{ label: label; value: 0 }\n\t}\n\n\tpub fun Inc(var self, delta: I64) {\n\t\tself.value += delta\n\t}\n\n\tpub fun Summary(self) -> String {\n\t\t\"${self.label} = ${self.value}\"\n\t}\n}\n\npub fun Main() -> I64 {\n\tlet c = Counter.New(\"hits\")\n\tc.Inc(3)\n\tPrintln(c.Summary()) // hits = 3\n\t0\n}" },
            related("structs-methods", "6-3")
          ]
        },
        language.fields.en,
        {
          id: "enums-match",
          h: "Tagged Enums & Exhaustive match",
          blocks: [
            { p: "Each variant of an <code>enum</code> can carry different data. A <code>match</code> must cover every possible value. Listing the variants explicitly lets the compiler identify matches that need updating when a variant is added. A wildcard <code>_</code> would also catch future variants." },
            { code: "lin", title: "shapes.lin", src: "enum Shape {\n\tCircle(F64)\n\tRect(F64, F64)\n\tPoint\n}\n\nfun Area(s: Shape) -> F64 {\n\tmatch s {\n\t\t.Circle(r) => 3.14159 * r * r\n\t\t.Rect(w, h) => w * h\n\t\t.Point => 0.0\n\t}\n}\n\npub fun Main() -> I64 {\n\tlet s: Shape = .Rect(4.0, 5.0) // dot-shorthand infers `Shape`\n\tPrintln(\"area = ${Area(s)}\")\n\t0\n}" },
            related("enums", "4-5")
          ]
        },
        language.patterns.en,
        {
          id: "nullable",
          h: "Null Safety with ?T",
          blocks: [
            { p: "<code>?T</code> abbreviates <code>Option[T]</code>. Write <code>.Some(value)</code> when a value is present and <code>.None</code> when absent. Reading an optional field through <code>?.</code> flattens the two optional layers. <code>??</code> evaluates the fallback only when the left side is absent." },
            { code: "lin", title: "nullable.lin", src: "struct Profile { pub nickname: ?String }\n\nfun Greet(p: ?^Profile) -> String {\n\t// `?.` safely accesses a field only if present\n\t// `??` provides a default value when the left side is .None\n\tlet name = p?.nickname ?? \"Guest\"\n\t\"Hello, ${name}!\"\n}\n\nfun IfLetDemo(opt: ?I64) {\n\t// Unwrap safely with `if let`\n\tif let .Some(v) = opt {\n\t\tPrintln(\"got number: ${v}\")\n\t} else {\n\t\tPrintln(\"nothing here\")\n\t}\n}\n\npub fun Main() -> I64 {\n\tPrintln(Greet(.None))\n\tPrintln(Greet(.Some(box Profile{ nickname: .Some(\"Lin\") })))\n\tIfLetDemo(.Some(7))\n\t0\n}" },
            related("option", "4-7")
          ]
        },
        {
          id: "error-handling",
          h: "Typed Error Handling (T ! E and try)",
          blocks: [
            { p: "Instead of invisible exceptions that can crash anywhere, Lin functions that may fail return a result type <code>T ! E</code> (meaning: either <code>.Ok(T)</code> or <code>.Err(E)</code>)." },
            { p: "Inside another function that returns a compatible error type, prefixing a call with <code>try</code> unwraps <code>.Ok(v)</code> or immediately returns <code>.Err(e)</code> to the caller — keeping the happy path clean and flat:" },
            { code: "lin", title: "errors.lin", src: "enum ConfigErr {\n\tEmptyName\n\tNegativePort(I64)\n}\n\nfun ValidatePort(p: I64) -> I64 ! ConfigErr {\n\tif p <= 0 { return .Err(.NegativePort(p)) }\n\t.Ok(p)\n}\n\nfun BuildEndpoint(host: String, port: I64) -> String ! ConfigErr {\n\tif host == \"\" { return .Err(.EmptyName) }\n\tlet validPort = try ValidatePort(port) // returns early if .Err\n\t.Ok(\"${host}:${validPort}\")\n}\n\npub fun Main() -> I64 {\n\tmatch BuildEndpoint(\"localhost\", 8080) {\n\t\t.Ok(ep) => Println(\"Listening on ${ep}\")\n\t\t.Err(.EmptyName) => Println(\"error: host cannot be empty\")\n\t\t.Err(.NegativePort(p)) => Println(\"error: invalid port ${p}\")\n\t}\n\t0\n}" },
            { callout: "note", html: "Return <code>T ! E</code> for a missing file, invalid input or a timeout so the caller can decide how to proceed. Use <code>panic</code> for a broken internal invariant. At a boundary that isolates failures, <code>recover</code> produces <code>T ! String</code>." },
            related("result-try", "5-4")
          ]
        },
        language.propagation.en,
        language.recovery.en
      ]
    },
    zh: {
      title: "类型、值与错误",
      lead: "用 struct、enum 与穷尽 match 构建清晰的数据模型，并借助 ?T 与 T ! E 在编译期消灭空指针崩溃和遗漏错误。",
      sections: [
        {
          id: "value-vs-box",
          h: "值拷贝与托管引用（box 和 ^T）",
          blocks: [
            { p: "复制 <code>Point</code> 和复制 <code>^Point</code> 有什么区别？先预测修改 <code>x</code> 之后两个变量各自的值。" },
            { ul: [
              "复制 <code>Point</code> 会复制字段值。这里的两个 <code>I64</code> 字段各自独立。若字段本身是引用或列表句柄，复制后仍会共享它指向的对象。",
              "<code>box</code> 分配一个托管对象并返回 <code>^Point</code>。复制引用后仍指向同一个对象。"
            ]},
            { code: "lin", title: "value_vs_box.lin", src: "struct Point { pub x: I64; pub y: I64 }\n\npub fun Main() -> I64 {\n\t// 值拷贝：修改 p2 不会影响 p1\n\tlet p1 = Point{ x: 1; y: 2 }\n\tvar p2 = p1\n\tp2.x = 99\n\tPrintln(\"value: p1.x=${p1.x}, p2.x=${p2.x}\") // 1, 99\n\n\t// 托管引用 (^Point)：r1 和 r2 指向同一个对象\n\tlet r1: ^Point = box Point{ x: 1; y: 2 }\n\tlet r2 = r1\n\tr2.x = 99\n\tPrintln(\"boxed: r1.x=${r1.x}, r2.x=${r2.x}\") // 99, 99\n\t0\n}" },
            { callout: "tip", html: "第一行打印 <code>1, 99</code>，第二行打印 <code>99, 99</code>。默认使用值。需要共享身份或建立递归结构时考虑 <code>box</code>。只想让函数修改调用者的值时，可以传 <code>var</code> 参数。" },
            related("value-vs-box", "4-8")
          ]
        },
        {
          id: "structs-methods",
          h: "结构体与方法（struct 与 def）",
          blocks: [
            { p: "<code>struct</code> 声明字段，<code>def</code> 为类型定义方法。只读接收者写成 <code>self</code>，需要修改字段时用 <code>var self</code>。接收者类型由 <code>def</code> 给出。调用方法时，编译器可以自动解引用一层 <code>^Counter</code>。" },
            { code: "lin", title: "counter.lin", src: "pub struct Counter {\n\tpub label: String\n\tpub value: I64\n}\n\ndef Counter {\n\tpub fun New(label: String) -> ^Counter {\n\t\tbox Counter{ label: label; value: 0 }\n\t}\n\n\tpub fun Inc(var self, delta: I64) {\n\t\tself.value += delta\n\t}\n\n\tpub fun Summary(self) -> String {\n\t\t\"${self.label} = ${self.value}\"\n\t}\n}\n\npub fun Main() -> I64 {\n\tlet c = Counter.New(\"hits\")\n\tc.Inc(3)\n\tPrintln(c.Summary()) // hits = 3\n\t0\n}" },
            related("structs-methods", "6-3")
          ]
        },
        language.fields.zh,
        {
          id: "enums-match",
          h: "带数据的枚举与穷尽 match",
          blocks: [
            { p: "<code>enum</code> 的每个变体可以携带不同的数据。<code>match</code> 必须覆盖所有可能的值。这里逐一列出变体，之后添加新变体时，编译器就能指出还需更新的分支。使用 <code>_</code> 兜底会一并匹配将来新增的变体。" },
            { code: "lin", title: "shapes.lin", src: "enum Shape {\n\tCircle(F64)\n\tRect(F64, F64)\n\tPoint\n}\n\nfun Area(s: Shape) -> F64 {\n\tmatch s {\n\t\t.Circle(r) => 3.14159 * r * r\n\t\t.Rect(w, h) => w * h\n\t\t.Point => 0.0\n\t}\n}\n\npub fun Main() -> I64 {\n\tlet s: Shape = .Rect(4.0, 5.0) // 已知目标类型时可直接用点号简写\n\tPrintln(\"area = ${Area(s)}\")\n\t0\n}" },
            related("enums", "4-5")
          ]
        },
        language.patterns.zh,
        {
          id: "nullable",
          h: "空值安全（?T）",
          blocks: [
            { p: "<code>?T</code> 是 <code>Option[T]</code> 的简写。用 <code>.Some(value)</code> 表示有值，<code>.None</code> 表示缺失。读取可选对象的可选字段时，<code>?.</code> 会合并两层可选性。用 <code>??</code> 提供缺省值，只有左侧缺失才会计算右侧。" },
            { code: "lin", title: "nullable.lin", src: "struct Profile { pub nickname: ?String }\n\nfun Greet(p: ?^Profile) -> String {\n\t// `?.` 在非空时安全访问字段\n\t// `??` 在左侧为 .None 时提供默认值\n\tlet name = p?.nickname ?? \"游客\"\n\t\"你好，${name}！\"\n}\n\nfun IfLetDemo(opt: ?I64) {\n\t// 用 `if let` 安全解包\n\tif let .Some(v) = opt {\n\t\tPrintln(\"拿到数值: ${v}\")\n\t} else {\n\t\tPrintln(\"值为空\")\n\t}\n}\n\npub fun Main() -> I64 {\n\tPrintln(Greet(.None))\n\tPrintln(Greet(.Some(box Profile{ nickname: .Some(\"Lin\") })))\n\tIfLetDemo(.Some(7))\n\t0\n}" },
            related("option", "4-7")
          ]
        },
        {
          id: "error-handling",
          h: "显式错误流（T ! E 与 try）",
          blocks: [
            { p: "Lin 不使用隐式异常（Exception），可能失败的函数直接把错误写在返回类型上：<code>T ! E</code>（成功返回 <code>.Ok(T)</code>，失败返回 <code>.Err(E)</code>）。" },
            { p: "调用这类函数时，在前面加上 <code>try</code> 关键字：成功则自动取出内部值，失败则直接把 <code>.Err(e)</code> 向上层返回，让主流程非常清爽：" },
            { code: "lin", title: "errors.lin", src: "enum ConfigErr {\n\tEmptyName\n\tNegativePort(I64)\n}\n\nfun ValidatePort(p: I64) -> I64 ! ConfigErr {\n\tif p <= 0 { return .Err(.NegativePort(p)) }\n\t.Ok(p)\n}\n\nfun BuildEndpoint(host: String, port: I64) -> String ! ConfigErr {\n\tif host == \"\" { return .Err(.EmptyName) }\n\tlet validPort = try ValidatePort(port) // 失败时自动提前返回 .Err\n\t.Ok(\"${host}:${validPort}\")\n}\n\npub fun Main() -> I64 {\n\tmatch BuildEndpoint(\"localhost\", 8080) {\n\t\t.Ok(ep) => Println(\"监听地址: ${ep}\")\n\t\t.Err(.EmptyName) => Println(\"错误：主机名不能为空\")\n\t\t.Err(.NegativePort(p)) => Println(\"错误：非法端口 ${p}\")\n\t}\n\t0\n}" },
            { callout: "note", html: "文件不存在、输入无效和请求超时可以作为 <code>T ! E</code> 交给调用者处理。内部不变量被破坏时，可以用 <code>panic</code> 报告。需要隔离失败的边界可用 <code>recover</code> 得到 <code>T ! String</code>。" },
            related("result-try", "5-4")
          ]
        },
        language.propagation.zh,
        language.recovery.zh
      ]
    }
  },
  {
    id: "generics-traits",
    en: {
      title: "Generics, Traits & Closures",
      lead: "Write reusable, zero-overhead abstractions with monomorphized generics, trait contracts, and first-class closures.",
      sections: [
        {
          id: "generics",
          h: "Type parameters and monomorphization",
          blocks: [
            { p: "<code>Pair[A, B]</code> leaves the field types to its users. From a <code>Pair[String, I64]</code> argument, the compiler infers that <code>Swap</code> returns <code>Pair[I64, String]</code>. It checks the generic body against declared constraints and specializes the implementation for the concrete types used." },
            { code: "lin", title: "generics.lin", src: "struct Pair[A, B] {\n\tpub first: A\n\tpub second: B\n}\n\nfun Swap[A, B](p: Pair[A, B]) -> Pair[B, A] {\n\tPair[B, A]{ first: p.second; second: p.first }\n}\n\npub fun Main() -> I64 {\n\tlet p = Pair[String, I64]{ first: \"age\"; second: 20 }\n\tlet q = Swap(p) // type parameters A, B inferred automatically\n\tPrintln(\"${q.first} -> ${q.second}\")\n\t0\n}" },
            { p: "Type arguments are invariant. A bound on <code>T</code> lets a function use the listed operations. It does not make <code>List[T]</code> interchangeable with a list of another element type." },
            related("generics", "4-11")
          ]
        },
        {
          id: "traits",
          h: "Traits & Implementations",
          blocks: [
            { p: "A <code>trait</code> lists method signatures. Declare an implementation with <code>def Book: Describable</code> and require it in generic code using <code>where T: Describable</code>. Define the implementation in the module that owns the type or the trait. Implementing a foreign trait for a foreign type in a third module triggers <code>SEM052</code>." },
            { code: "lin", title: "traits.lin", src: "trait Describable {\n\tfun Describe(self) -> String\n}\n\nstruct Book { pub title: String; pub pages: I64 }\nstruct Movie { pub title: String; pub mins: I64 }\n\ndef Book: Describable {\n\tfun Describe(self) -> String { \"Book: ${self.title} (${self.pages}p)\" }\n}\n\ndef Movie: Describable {\n\tfun Describe(self) -> String { \"Movie: ${self.title} (${self.mins}m)\" }\n}\n\nfun PrintCard[T](item: T) where T: Describable {\n\tPrintln(\"[Card] ${item.Describe()}\")\n}\n\npub fun Main() -> I64 {\n\tPrintCard(Book{ title: \"Lin Guide\"; pages: 120 })\n\tPrintCard(Movie{ title: \"Inception\"; mins: 148 })\n\t0\n}" },
            related("traits-impl", "4-9")
          ]
        },
        language.methods.en,
        language.conditional.en,
        language.dynamic.en,
        language.extensions.en,
        {
          id: "closures",
          h: "Closures & Higher-Order Functions",
          blocks: [
            { p: "<code>(I64) -&gt; I64</code> is the type of a function that takes and returns an <code>I64</code>. The closure passed to <code>ApplyAll</code> captures <code>factor</code>. Capturing an enclosing <code>var</code> parameter or a stack-backed slice is prohibited. Copy data into an independent value or managed collection if it must outlive the call." },
            { code: "lin", title: "closures.lin", src: "fun ApplyAll(items: List[I64], f: (I64) -> I64) -> List[I64] {\n\tlet out: List[I64] = []\n\tfor x in items {\n\t\tout.Push(f(x))\n\t}\n\tout\n}\n\npub fun Main() -> I64 {\n\tlet factor = 10\n\tlet scaled = ApplyAll([1, 2, 3], (x: I64) => {\n\t\tx * factor // captures `factor` from outer scope\n\t})\n\tfor v in scaled {\n\t\tPrintln(\"${v}\") // 10, 20, 30\n\t}\n\t0\n}" },
            related("closures", "7-4")
          ]
        },
        language.iteration.en
      ]
    },
    zh: {
      title: "泛型、Trait 与闭包",
      lead: "用单态化泛型、Trait 契约与一等闭包编写可复用、零装箱开销的抽象代码。",
      sections: [
        {
          id: "generics",
          h: "类型参数与单态化",
          blocks: [
            { p: "<code>Pair[A, B]</code> 把两个字段的类型留给使用者。传入 <code>Pair[String, I64]</code>，编译器就能推导 <code>Swap</code> 的返回类型是 <code>Pair[I64, String]</code>。编译器先按声明中的约束检查函数体，再为使用到的具体类型生成实现。" },
            { code: "lin", title: "generics.lin", src: "struct Pair[A, B] {\n\tpub first: A\n\tpub second: B\n}\n\nfun Swap[A, B](p: Pair[A, B]) -> Pair[B, A] {\n\tPair[B, A]{ first: p.second; second: p.first }\n}\n\npub fun Main() -> I64 {\n\tlet p = Pair[String, I64]{ first: \"age\"; second: 20 }\n\tlet q = Swap(p) // 编译器自动推导类型参数 A 和 B\n\tPrintln(\"${q.first} -> ${q.second}\")\n\t0\n}" },
            { p: "泛型参数具有不变性。约束决定函数内能对 <code>T</code> 使用哪些操作。两种类型即使实现同一个 Trait，对应的两种 <code>List</code> 也不能直接互换。" },
            related("generics", "4-11")
          ]
        },
        {
          id: "traits",
          h: "Trait 约束与 def 实现",
          blocks: [
            { p: "<code>trait</code> 列出一组方法签名。用 <code>def Book: Describable</code> 声明实现，再用 <code>where T: Describable</code> 说明泛型函数需要哪些能力。实现应放在定义类型或定义 Trait 的模块。在第三个模块里给外部类型实现外部 Trait 会触发 <code>SEM052</code>。" },
            { code: "lin", title: "traits.lin", src: "trait Describable {\n\tfun Describe(self) -> String\n}\n\nstruct Book { pub title: String; pub pages: I64 }\nstruct Movie { pub title: String; pub mins: I64 }\n\ndef Book: Describable {\n\tfun Describe(self) -> String { \"书籍: ${self.title}（${self.pages} 页）\" }\n}\n\ndef Movie: Describable {\n\tfun Describe(self) -> String { \"电影: ${self.title}（${self.mins} 分钟）\" }\n}\n\nfun PrintCard[T](item: T) where T: Describable {\n\tPrintln(\"[卡片] ${item.Describe()}\")\n}\n\npub fun Main() -> I64 {\n\tPrintCard(Book{ title: \"Lin 手册\"; pages: 120 })\n\tPrintCard(Movie{ title: \"盗梦空间\"; mins: 148 })\n\t0\n}" },
            related("traits-impl", "4-9")
          ]
        },
        language.methods.zh,
        language.conditional.zh,
        language.dynamic.zh,
        language.extensions.zh,
        {
          id: "closures",
          h: "闭包与高阶函数",
          blocks: [
            { p: "<code>(I64) -&gt; I64</code> 表示接收并返回 <code>I64</code> 的函数值。传给 <code>ApplyAll</code> 的闭包捕获了外层的 <code>factor</code>。不能捕获外层的 <code>var</code> 形参或指向栈存储的切片。若任务需要保留这些数据，先复制成独立的值或托管集合。" },
            { code: "lin", title: "closures.lin", src: "fun ApplyAll(items: List[I64], f: (I64) -> I64) -> List[I64] {\n\tlet out: List[I64] = []\n\tfor x in items {\n\t\tout.Push(f(x))\n\t}\n\tout\n}\n\npub fun Main() -> I64 {\n\tlet factor = 10\n\tlet scaled = ApplyAll([1, 2, 3], (x: I64) => {\n\t\tx * factor // 捕获外层的 factor\n\t})\n\tfor v in scaled {\n\t\tPrintln(\"${v}\") // 10, 20, 30\n\t}\n\t0\n}" },
            related("closures", "7-4")
          ]
        },
        language.iteration.zh
      ]
    }
  },
  language.compileTime,
  libraries,
  {
    id: "concurrency",
    en: {
      title: "Concurrency & Async I/O",
      lead: "Run thousands of lightweight tasks with spawn, pass data safely through Channel[T] and select, protect shared state with Mutex[T], and write non-blocking networking.",
      sections: [
        tasks.en,
        {
          id: "go-channels",
          h: "Lightweight Tasks (spawn) & Channels (<-)",
          blocks: [
            { p: "<code>spawn</code> returns a <code>Task[T]</code>. Wait for it with <code>Join</code>. Here a worker reads three integers from one channel and sends their squares on another. The results buffer holds all three values, so joining before reading works. With a smaller buffer, receive the results first to avoid a deadlock." },
            { code: "lin", title: "worker_pool.lin", src: "pub fun Main() -> I64 {\n\tlet jobs: Channel[I64] = Channel.New(4)     // buffered channel (capacity 4)\n\tlet results: Channel[I64] = Channel.New(4)\n\n\t// Spawn a worker coroutine\n\tlet worker = spawn {\n\t\tfor _ in 0..3 {\n\t\t\tif let .Some(n) = <-jobs {\n\t\t\t\t_ = results <- (n * n)\n\t\t\t}\n\t\t}\n\t}\n\n\t// Send 3 jobs\n\t_ = jobs <- 2\n\t_ = jobs <- 5\n\t_ = jobs <- 9\n\tworker.Join()\n\n\t// Collect 3 results\n\tfor _ in 0..3 {\n\t\tif let .Some(v) = <-results {\n\t\t\tPrintln(\"square = ${v}\")\n\t\t}\n\t}\n\t0\n}" },
            { callout: "tip", html: "<code>ch &lt;- value</code> sends and returns <code>Unit ! ChanSendError</code>. No other task closes these channels, so the example discards the send result with <code>_ =</code>. A receive <code>&lt;-ch</code> returns <code>?T</code>. After closure, buffered values are delivered before <code>.None</code>. Use <code>TrySend</code> and <code>TryRecv</code> for nonblocking operations." },
            related("when-target", "9-2")
          ]
        },
        {
          id: "select-mutex",
          h: "Multiplexing with select & Shared State with Mutex[T]",
          blocks: [
            { p: "<code>select</code> chooses one ready arm. The first channel has a buffered message, so this prints <code>A: hello</code>. With neither receive ready, <code>_</code> would run immediately. Omit it to wait for a channel." },
            { code: "lin", title: "select_demo.lin", src: selectExample },
            { p: "If multiple tasks must update a shared counter or cache directly, wrap the data in the built-in <code>Mutex[T]</code> and update it safely inside <code>mu.With((p) => { ... })</code>:" },
            { code: "lin", title: "mutex_demo.lin", src: "pub fun Main() -> I64 {\n\tlet counter = Mutex.New(0)\n\tlet t1 = spawn {\n\t\tfor i in 0..1000 {\n\t\t\tcounter.With((p) => { *p += 1 })\n\t\t}\n\t}\n\tlet t2 = spawn {\n\t\tfor i in 0..1000 {\n\t\t\tcounter.With((p) => { *p += 1 })\n\t\t}\n\t}\n\tt1.Join()\n\tt2.Join()\n\tPrintln(\"final = ${counter.Get()}\") // always 2000\n\t0\n}" },
            { callout: "tip", html: "<strong>Catch race bugs automatically:</strong> Run <code>lin test --race</code> or <code>lin run --race</code> to detect unsynchronized concurrent reads/writes at runtime. See <a href=\"#testing-diagnostics/race-detector\">Data Race Detector</a>." }
          ]
        },
        coordination.en,
        globals.en,
        {
          id: "networking",
          h: "Non-Blocking Networking, TLS 1.3 & HTTPS",
          blocks: [
            { p: "<code>std.net</code> integrates with Lin's runtime poller, so writing straightforward synchronous-looking code inside <code>spawn { ... }</code> automatically yields while waiting on sockets. On top of <code>std.net</code>, <code>std.crypto</code> and <code>std.tls</code> provide a zero-dependency TLS 1.3 client &amp; server, and <code>std.http</code> provides HTTP/1.1 + native HTTPS client/server, a pooled Keep-Alive <code>Client</code>, WHATWG SSE streaming (<code>OpenSse</code> / <code>BeginSse</code>), and <code>ResponseWriter.Hijack</code> protocol upgrades:" },
            { code: "lin", title: "tcp_echo.lin", src: "import std.io\nimport std.net\n\npub fun Main() -> I64 {\n\tlet addr = net.SocketAddr.Parse(\"127.0.0.1:8080\") ?? net.SocketAddr.New(net.IpAddr.LocalhostV4(), 8080u16)\n\tvar listener = match net.TcpListener.Listen(addr) {\n\t\t.Ok(l) => l\n\t\t.Err(e) => { Println(\"listen failed: ${e}\"); return 1 }\n\t}\n\tdefer { listener.Close() }\n\tPrintln(\"Echo server listening on 127.0.0.1:8080\")\n\tfor {\n\t\tif let .Ok(conn) = listener.Accept() {\n\t\t\t_ = spawn {\n\t\t\t\tvar c = conn\n\t\t\t\tdefer { c.Close() }\n\t\t\t\tlet buf: List[U8] = []\n\t\t\t\tif let .Ok(n) = c.Read(buf, 4096) {\n\t\t\t\t\tif n > 0 {\n\t\t\t\t\t\t_ = io.WriteAll(var c, buf[0..n])\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\t0\n}" }
          ]
        },
        http.en
      ]
    },
    zh: {
      title: "并发与异步 I/O",
      lead: "用 spawn 启动轻量协程，通过 Channel[T]（<-）与 select 安全通信，用 Mutex[T] 保护共享状态，并用同步风格写出高并发网络服务。",
      sections: [
        tasks.zh,
        {
          id: "go-channels",
          h: "轻量协程（spawn）与通道（Channel / <-）",
          blocks: [
            { p: "<code>spawn</code> 返回一个 <code>Task[T]</code>，可通过 <code>Join</code> 等待结果。这个例子向工作任务发送三个整数，再从第二个通道接收平方值。结果通道可以缓存所有三个值，因此这里可以先 <code>Join</code>。若减少容量，应先接收结果，避免两个任务相互等待。" },
            { code: "lin", title: "worker_pool.lin", src: "pub fun Main() -> I64 {\n\tlet jobs: Channel[I64] = Channel.New(4)     // 容量为 4 的带缓冲通道\n\tlet results: Channel[I64] = Channel.New(4)\n\n\t// 启动后台工作协程\n\tlet worker = spawn {\n\t\tfor _ in 0..3 {\n\t\t\tif let .Some(n) = <-jobs {\n\t\t\t\t_ = results <- (n * n)\n\t\t\t}\n\t\t}\n\t}\n\n\t// 发送 3 个任务\n\t_ = jobs <- 2\n\t_ = jobs <- 5\n\t_ = jobs <- 9\n\tworker.Join()\n\n\t// 收集 3 个结果\n\tfor _ in 0..3 {\n\t\tif let .Some(v) = <-results {\n\t\t\tPrintln(\"平方结果 = ${v}\")\n\t\t}\n\t}\n\t0\n}" },
            { callout: "tip", html: "<code>ch &lt;- value</code> 发送并返回 <code>Unit ! ChanSendError</code>。例子中没有其他任务关闭通道，因此用 <code>_ =</code> 显式丢弃发送结果。接收 <code>&lt;-ch</code> 返回 <code>?T</code>。关闭后仍可读出缓冲消息，耗尽后得到 <code>.None</code>。非阻塞收发用 <code>TrySend</code> 和 <code>TryRecv</code>。" },
            related("when-target", "9-2")
          ]
        },
        {
          id: "select-mutex",
          h: "多路复用（select）与互斥锁（Mutex[T]）",
          blocks: [
            { p: "<code>select</code> 从就绪的分支里选一个执行。第一个通道已有缓冲消息，因此输出 <code>A: hello</code>。若两个通道都没准备好，<code>_</code> 分支会立即执行。去掉该分支就会等待。" },
            { code: "lin", title: "select_demo.lin", src: selectExample },
            { p: "如果多个协程需要直接读写同一份共享数据（例如全局计数器、内存缓存），请使用内置的 <code>Mutex[T]</code>，并通过 <code>mu.With((p) => { ... })</code> 在加锁作用域内修改：" },
            { code: "lin", title: "mutex_demo.lin", src: "pub fun Main() -> I64 {\n\tlet counter = Mutex.New(0)\n\tlet t1 = spawn {\n\t\tfor i in 0..1000 {\n\t\t\tcounter.With((p) => { *p += 1 })\n\t\t}\n\t}\n\tlet t2 = spawn {\n\t\tfor i in 0..1000 {\n\t\t\tcounter.With((p) => { *p += 1 })\n\t\t}\n\t}\n\tt1.Join()\n\tt2.Join()\n\tPrintln(\"最终计数 = ${counter.Get()}\") // 稳定为 2000\n\t0\n}" },
            { callout: "tip", html: "<strong>自动捕获并发竞争 Bug：</strong>执行 <code>lin test --race</code> 或 <code>lin run --race</code> 即可在运行时检测未同步的并发读写。详见 <a href=\"#testing-diagnostics/race-detector\">数据竞争检测</a>。" }
          ]
        },
        coordination.zh,
        globals.zh,
        {
          id: "networking",
          h: "基于 std.net / std.tls / std.http 的非阻塞网络编程",
          blocks: [
            { p: "<code>std.net</code> 已接入运行时事件轮询器。你在 <code>spawn { ... }</code> 里按直观的同步方式读写 Socket，底层会在等待网络 I/O 时自动让出调度；在此之上，<code>std.crypto</code> 与 <code>std.tls</code> 提供零外部依赖的 TLS 1.3 客户端与服务端，<code>std.http</code> 提供 HTTP/1.1 与原生 HTTPS 客户端/服务端、Keep-Alive 连接池 <code>Client</code>、SSE 流式读写（<code>OpenSse</code> / <code>BeginSse</code>）及 <code>ResponseWriter.Hijack</code> 协议升级：" },
            { code: "lin", title: "tcp_echo.lin", src: "import std.io\nimport std.net\n\npub fun Main() -> I64 {\n\tlet addr = net.SocketAddr.Parse(\"127.0.0.1:8080\") ?? net.SocketAddr.New(net.IpAddr.LocalhostV4(), 8080u16)\n\tvar listener = match net.TcpListener.Listen(addr) {\n\t\t.Ok(l) => l\n\t\t.Err(e) => { Println(\"监听端口失败: ${e}\"); return 1 }\n\t}\n\tdefer { listener.Close() }\n\tPrintln(\"Echo 服务已启动: 127.0.0.1:8080\")\n\tfor {\n\t\tif let .Ok(conn) = listener.Accept() {\n\t\t\t_ = spawn {\n\t\t\t\tvar c = conn\n\t\t\t\tdefer { c.Close() }\n\t\t\t\tlet buf: List[U8] = []\n\t\t\t\tif let .Ok(n) = c.Read(buf, 4096) {\n\t\t\t\t\tif n > 0 {\n\t\t\t\t\t\t_ = io.WriteAll(var c, buf[0..n])\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\t0\n}" }
          ]
        },
        http.zh
      ]
    }
  },
  {
    id: "unsafe-ffi-nogc",
    en: {
      title: "Memory, FFI and bare metal",
      lead: "Drop down to raw pointers, interoperate with C libraries (shared or static), target 29 platforms with @When, and write allocation-free @NoGC, UEFI, or bare-metal code.",
      sections: [
        pointers.en,
        ffi.en,
        layout.en,
        assembly.en,
        runtime.en,
        {
          id: "conditional-compile",
          h: "Conditional Compilation (@When)",
          blocks: [
            { p: "Select platform-specific declarations with <code>@When</code>. Prefer a capability such as <code>BuildTarget.HAS_FS</code> when all that matters is whether you can open files. See <a href=\"#compile-time/when\">conditional compilation</a> for file and declaration groups." },
            { code: "lin", title: "platform.lin", src: "@When(BuildTarget.OS == .Windows)\npub fun PlatformTag() -> String { \"windows\" }\n\n@When(BuildTarget.OS == .Linux)\npub fun PlatformTag() -> String { \"linux\" }\n\n@When(BuildTarget.OS == .MacOS || BuildTarget.OS == .Ios)\npub fun PlatformTag() -> String { \"apple\" }\n\n@When(BuildTarget.OS == .Android || BuildTarget.OS == .Ohos)\npub fun PlatformTag() -> String { \"mobile-elf\" }\n\n@When(BuildTarget.ARCH == .Wasm32)\npub fun PlatformTag() -> String { \"wasm32\" }" },
            related("when-target", "11-3")
          ]
        },
        {
          id: "nogc-core",
          h: "@NoGC and runtime-free builds",
          blocks: [
            { p: "Use <code>@NoGC</code> to constrain managed allocations in a function. Choose <code>--bare</code> to build an entire program without the runtime." },
            { ul: [
              "<code>@NoGC</code> or <code>@file:NoGC</code> excludes operations that allocate on the GC heap and calls without the required guarantee. Fixed arrays, slices and compliant functions remain available. Explicit unmanaged allocation is possible. Check both kinds with <a href=\"#tooling/audit\"><code>@audit.NoAlloc</code></a>.",
              "<code>bare = true</code> or <code>--bare</code> removes GC and the scheduler. Host runtime operations such as <code>Println</code> trigger <code>SEM065</code>. Dependencies can contain multiple implementations. Use conditional compilation to keep the code selected for this target compatible.",
              "<code>asm</code> &amp; low-level attributes: Controlled inline assembly <code>asm(x, out y, \"memory\") { ... }</code> (with <code>.byte</code>/<code>.hword</code>/<code>.word</code>), plus <code>@Naked</code>, <code>@Interrupt</code>, <code>@Section</code>, <code>@Align</code>, <code>@Packed</code>, <code>@Union</code>, <code>@Weak</code>, and <code>@Cold</code>.",
              "<code>@file:Unsafe</code> / <code>unsafe = true</code>: Marks a low-level file or HAL package as implicitly <code>unsafe</code> inside its bodies without weakening the external safety contract of its <code>pub</code> API.",
              "<code>@PanicHandler</code>: Registers a single global no-GC panic hook (invoked on bare-metal panics before hardware trap, and on uncaught panics in hosted apps)."
            ]},
            { code: "lin", title: "nogc_math.lin", src: "import core.math\nimport core.fmt\n\n@NoGC\npub fun SmoothStep(edge0: F64, edge1: F64, x: F64) -> F64 {\n\tlet t = math.Clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0)\n\tt * t * (3.0 - 2.0 * t)\n}\n\n@NoGC\npub fun FormatTag(id: I64) -> fmt.FixedBuf {\n\tvar buf = fmt.FixedBuf.New()\n\tfmt.WriteString(var buf, \"id=\")\n\tfmt.WriteI64(var buf, id)\n\tbuf\n}\n\n@When(BuildTarget.ARCH == .X86_64)\n@NoGC\npub fun AddAsm(a: I64, step: I64) -> I64 {\n\tvar acc = a\n\tunsafe {\n\t\tasm(var acc, step, \"cc\", .Pure) {\n\t\t\tadd ${acc}, ${step}\n\t\t}\n\t}\n\tacc\n}" },
            { p: "<a href=\"#libraries/index\">Browse the core and standard libraries</a> to check module capabilities. For a minimal entry point see <a href=\"#targets/firmware\">firmware builds</a>." },
            related("nogc", "10-5")
          ]
        }
      ]
    },
    zh: {
      title: "内存、FFI 与裸机",
      lead: "在需要极致性能或对接外部 C 库时，安全下探至裸指针、动态/静态 C FFI、全平台条件编译与 @NoGC / bare 裸机代码。",
      sections: [
        pointers.zh,
        ffi.zh,
        layout.zh,
        assembly.zh,
        runtime.zh,
        {
          id: "conditional-compile",
          h: "条件编译（@When）",
          blocks: [
            { p: "写平台相关代码时，用 <code>@When</code> 选择声明。若只依赖某项能力，例如能否打开文件，优先查询 <code>BuildTarget.HAS_FS</code>。<a href=\"#compile-time/when\">条件编译</a>一节介绍如何按文件和声明分组。" },
            { code: "lin", title: "platform.lin", src: "@When(BuildTarget.OS == .Windows)\npub fun PlatformTag() -> String { \"windows\" }\n\n@When(BuildTarget.OS == .Linux)\npub fun PlatformTag() -> String { \"linux\" }\n\n@When(BuildTarget.OS == .MacOS || BuildTarget.OS == .Ios)\npub fun PlatformTag() -> String { \"apple\" }\n\n@When(BuildTarget.OS == .Android || BuildTarget.OS == .Ohos)\npub fun PlatformTag() -> String { \"mobile-elf\" }\n\n@When(BuildTarget.ARCH == .Wasm32)\npub fun PlatformTag() -> String { \"wasm32\" }" },
            related("when-target", "11-3")
          ]
        },
        {
          id: "nogc-core",
          h: "@NoGC 与无运行时构建",
          blocks: [
            { p: "限制某个函数分配托管对象时用 <code>@NoGC</code>。构建不带运行时的整个程序时用 <code>--bare</code>。" },
            { ul: [
              "<code>@NoGC</code> 或 <code>@file:NoGC</code> 禁止触发托管分配的操作和未满足约束的调用。可以使用定长数组、切片和满足约束的函数。它仍允许显式的非托管分配。要检查两种分配，见 <a href=\"#tooling/audit\"><code>@audit.NoAlloc</code></a>。",
              "<code>bare = true</code> 或 <code>--bare</code> 禁用 GC 与调度器。<code>Println</code> 等依赖宿主运行时的操作会触发 <code>SEM065</code>。依赖包可含多种实现，用条件编译确保目标只保留满足约束的代码。",
              "<code>asm</code> 与底层属性：受控内嵌汇编 <code>asm(x, out y, \"memory\") { ... }</code>（支持寄存器操作数与 <code>.byte</code>/<code>.hword</code>/<code>.word</code>），配合 <code>@Naked</code>、<code>@Interrupt</code>、<code>@Section</code>、<code>@Align</code>、<code>@Packed</code>、<code>@Union</code>、<code>@Weak</code> 与 <code>@Cold</code>。",
              "<code>@file:Unsafe</code> / <code>unsafe = true</code>：让底层驱动或 HAL 包内部免写重复 <code>unsafe { ... }</code>，同时保持对外 <code>pub</code> API 安全契约不变。",
              "<code>@PanicHandler</code>：注册全局唯一的无 GC 崩溃接管函数（裸跑模式在硬件 trap 前触发；有运行时模式在未捕获 <code>panic</code> 退出前触发）。"
            ]},
            { code: "lin", title: "nogc_math.lin", src: "import core.math\nimport core.fmt\n\n@NoGC\npub fun SmoothStep(edge0: F64, edge1: F64, x: F64) -> F64 {\n\tlet t = math.Clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0)\n\tt * t * (3.0 - 2.0 * t)\n}\n\n@NoGC\npub fun FormatTag(id: I64) -> fmt.FixedBuf {\n\tvar buf = fmt.FixedBuf.New()\n\tfmt.WriteString(var buf, \"id=\")\n\tfmt.WriteI64(var buf, id)\n\tbuf\n}\n\n@When(BuildTarget.ARCH == .X86_64)\n@NoGC\npub fun AddAsm(a: I64, step: I64) -> I64 {\n\tvar acc = a\n\tunsafe {\n\t\tasm(var acc, step, \"cc\", .Pure) {\n\t\t\tadd ${acc}, ${step}\n\t\t}\n\t}\n\tacc\n}" },
            { p: "从<a href=\"#libraries/index\">核心库与标准库索引</a>查看模块能力。最小入口见<a href=\"#targets/firmware\">固件构建</a>。" },
            related("nogc", "10-5")
          ]
        }
      ]
    }
  },
  {
    id: "cli-packages",
    en: {
      title: "CLI and packages",
      lead: "A complete reference to every lin subcommand, cross-compilation targets, lin.toml manifests, Git dependency locking with lin.lock, and multi-package workspaces.",
      sections: [
        overview.en,
        {
          id: "build-run-check",
          h: "Checking, Building, Running & Caching",
          blocks: [
            { p: "When you run <code>lin check</code>, <code>lin build</code>, or <code>lin run</code> inside a folder containing <code>lin.toml</code>, you can omit the file path — Lin automatically reads the package entry point from <code>lin.toml</code>." },
            { code: "bash", title: "Everyday build workflow", src: "# 1. Instant type check (great in CI with --deny-warnings)\nlin check\nlin check --deny-warnings\n\n# 2. Build default host binary into .lin/bin/<package_name>\nlin build\n\n# 3. Build a single standalone file or specify output path\nlin build hello.lin -o hello\n\n# 4. Build a C-compatible shared (.dll/.so/.dylib) or static (.a/.lib) library\nlin build mylib --shared -o mylib.dll\nlin build mylib --static -o libmylib.a\n\n# 5. Enforce zero-libc Linux gate or bare-metal no-runtime mode\nlin build . --target x86_64-linux --no-libc\nlin build fw --target thumbv7em-none --bare\n\n# 6. Bypass the build cache (.lin/cache/build/) or compile & run right away\nlin build --no-cache\nlin run ." },
            { p: "Builds can reuse compiled modules. If the output is unexpected, compare a <a href=\"#targets/cache\">build without the cache</a> under the same target and flags." }
          ]
        },
        {
          id: "cross-compile",
          h: "Cross-Compilation & Multi-Target Builds",
          blocks: [
            { p: "Lin emits native binaries, archives, firmware and web modules using its built-in backends. Run <code>lin targets</code> to check formats and capabilities. <a href=\"#targets\">Choose an output for deployment</a>." },
            { table: [
              ["Target String", "Output Format", "Platform &amp; Notes"],
              ["<code>x86_64-windows</code> / <code>aarch64-windows</code>", "PE64 (<code>.exe</code> / <code>.dll</code> / <code>.lib</code>)", "Windows x86_64 &amp; ARM64 (COFF static libs)"],
              ["<code>x86_64-linux</code> / <code>aarch64-linux</code> / <code>riscv64-linux</code> / <code>loongarch64-linux</code>", "Static ELF64 / <code>.so</code> / <code>.a</code>", "Default zero-libc pure-syscall static binaries (runs on Alpine &amp; scratch)"],
              ["<code>x86_64-freebsd</code> / <code>aarch64-freebsd</code>", "ELF64 (FreeBSD ABI) / <code>.so</code> / <code>.a</code>", "FreeBSD x86_64 &amp; ARM64"],
              ["<code>aarch64-macos</code>", "Mach-O 64 / <code>.dylib</code> / <code>.a</code>", "Apple Silicon macOS (16KB page layout + Ad-hoc SHA-256 signing)"],
              ["<code>aarch64-android</code> / <code>x86_64-android</code>", "ELF64 <code>.so</code> / <code>.a</code>", "Android 16KB-aligned Bionic libraries (zero NDK)"],
              ["<code>aarch64-ohos</code> / <code>riscv64-ohos</code> / <code>loongarch64-ohos</code>", "ELF64 <code>.so</code> / <code>.a</code>", "OpenHarmony ARM64, RISC-V 64 &amp; LoongArch64 musl libraries"],
              ["<code>aarch64-ios</code> / <code>aarch64-iossim</code>", "Mach-O 64 <code>.dylib</code> / <code>.a</code>", "iOS &amp; iOS Simulator (<code>@rpath</code> + <code>__.SYMDEF</code>, zero Xcode)"],
              ["<code>wasm32-wasi</code> / <code>wasm32-none</code>", "WebAssembly (<code>.wasm</code>)", "WASI Preview 1 commands and standalone modules with GC, no threads"],
              ["<code>js</code> / <code>js-web</code> / <code>js-none</code>", "ES Module (<code>.mjs</code>)", "Standalone JS module with WASM32-isomorphic ABI (Node.js &amp; browsers)"],
              ["<code>x86_64-uefi</code> / <code>aarch64-uefi</code> / <code>riscv64-uefi</code> / <code>loongarch64-uefi</code>", "PE32+ (<code>.efi</code>)", "64-bit UEFI applications (<code>@Export(\"efi_main\")</code>, zero external linker)"],
              ["<code>x86_64-none</code> / <code>aarch64-none</code> / <code>loongarch64-none</code>", "ELF64 (<code>.elf</code>)", "64-bit freestanding OS kernels (<code>@Export(\"_start\")</code>)"],
              ["<code>riscv32-none</code> / <code>riscv64-none</code> / <code>thumbv7em-none</code>", "ELF32/64 (<code>.elf</code>) / <code>.bin</code> / <code>.hex</code> / <code>.uf2</code>", "Bare-metal RISC-V 32/64 &amp; ARM Cortex-M MCUs"]
            ]},
            { code: "bash", title: "Cross-compiling desktop, mobile, web & MCU targets", src: "# Default zero-libc static Linux executable from Windows or macOS:\nlin build . --target x86_64-linux\n\n# Mobile native libraries with zero NDK / Xcode:\nlin build mylib --target aarch64-android --shared\nlin build mylib --target aarch64-ios --static\n\n# Bare-metal MCU firmware:\nlin build fw --target thumbv7em-none --bare\n\n# Build multiple targets in one command (comma-separated):\nlin build . --target x86_64-windows,x86_64-linux,aarch64-macos" },
            { callout: "tip", html: "<strong>Zero-libc hard gate:</strong> Full-runtime <code>x86_64-linux</code> binaries already emit zero-libc static ELF64 by default (falling back to dynamic <code>libc.so.6</code> only if you declare third-party C <code>@Extern</code> symbols). Add <code>no_libc = true</code> in <code>lin.toml</code> or pass <code>--no-libc</code> to make any accidental C <code>@Extern</code> dependency a compile error." },
            { p: "You can also declare default release targets right inside <code>lin.toml</code> under <code>[package]</code> so plain <code>lin build</code> produces all of them:" },
            { code: "toml", title: "lin.toml", src: "[package]\nname = \"myapp\"\nversion = \"0.1.0\"\ntargets = [\"x86_64-windows\", \"x86_64-linux\", \"aarch64-macos\"]" }
          ]
        },
        {
          id: "manifest-deps",
          h: "Package Management: lin.toml & lin.lock",
          blocks: [
            { p: "Lin includes <code>core</code> for low-level primitives and <code>std</code> for cross-platform APIs. <a href=\"https://github.com/lin-community/grove\">Grove</a> adds community-maintained modules for application development. Use Git and curl to add it from the <a href=\"../../packages/#lin-community/grove\">public index</a> in a folder containing <code>lin.toml</code>." },
            { code: "bash", title: "Find and add Grove", src: "lin search grove\nlin info lin-community/grove\nlin add lin-community/grove" },
            { p: "See <a href=\"#libraries/layers\">libraries and imports</a> for the full <code>grove.datetime</code> example." },
            { h3: "Declaring dependencies" },
            { p: "<code>lin add</code> selects the highest stable release, writes a compatible requirement to <code>lin.toml</code> and locks the chosen revision in <code>lin.lock</code>. Use <code>--as</code> to rename an import or <code>--version</code> to select a version. Run <code>lin remove grove</code> to remove the dependency." },
            { code: "toml", title: "lin.toml (dependency forms)", src: "[package]\nname = \"game_server\"\nversion = \"0.1.0\"\nentry = \"src\"          # optional: defaults to src\n# Optional build-mode gates:\n# bare = true          # no GC / no runtime (for core/HAL/MCU)\n# unsafe = true        # implicit unsafe inside package bodies\n# shared = true        # emit .dll / .so / .dylib by default\n# static = true        # emit .a / .lib static library by default\n# no_libc = true       # forbid external C @Extern fallback to libc\n\n[dependencies]\n# 1. Static package index (owner/name): auto-imports as `import log`\n\"alice/log\" = \"1.2.0\"\n# Same-name package from another author using a package-level alias:\nbob_log = { pkg = \"bob/log\", version = \"2.0.0\" }\n\n# 2. Local sibling package\nprotocol = { path = \"../protocol\" }\n\n# 3. Direct Git dependency (pinned by tag, branch, or commit rev)\nmonorepo_pkg = { git = \"https://github.com/example/mono.git\", branch = \"main\", subdir = \"packages/math\" }\n\n# 4. Platform-conditional dependencies\n[target.x86_64-windows.dependencies]\nwin_audio = { path = \"../win_audio\" }" },
            { h3: "Fetching & locking dependencies" },
            { p: "Commit <code>lin.lock</code> and ignore <code>.lin/</code>. Builds and <code>lin fetch</code> use matching pins without reading the index. Lin shares immutable package sources across projects under <code>$LIN_HOME/cache/pkg/</code>. Use <code>lin update</code> to refresh the index selections and Git refs. Both commands accept <code>--target</code>." },
            { p: "<code>1.2.3</code> is exact. <code>^1.2.3</code> accepts upgrades below 2.0.0, <code>^0.2.3</code> below 0.3.0, and <code>^0.0.3</code> stays on 0.0.3. <code>~1.2.3</code> allows patch updates. <code>*</code> selects the highest stable release. Request prereleases explicitly, for example <code>1.2.3-rc.1</code>." },
            { code: "bash", title: "Review the lockfile after updating", src: "lin fetch\nlin update\ngit diff -- lin.lock" },
            { h3: "Installing command-line tools" },
            { p: "A package can declare several commands in <code>[[bin]]</code>. Run <code>lin install owner/name</code> to install them all, or <code>lin install owner/name --bin mytool</code> to install one. List tools with <code>lin install --list</code> and remove one with <code>lin uninstall mytool</code>. This leaves project dependencies unchanged." },
            related(null, "3-3")
          ]
        },
        {
          id: "dependency-review",
          h: "Trace dependencies and review API changes",
          blocks: [
            { p: "After <a href=\"#cli-packages/manifest-deps\">adding Grove</a>, trace the dependency by its alias. Use <code>lin vendor</code> to copy resolved dependencies into your project for an offline build." },
            { code: "bash", title: "Trace and vendor dependencies", src: "lin why grove\nlin vendor --locked\nlin build --offline --vendor" },
            { p: "Use <code>[dev-dependencies]</code> for test tools and <code>[features]</code> to group optional functionality. For a library, save a semantic snapshot before changing the public API. After your edits, compare the package against that snapshot." },
            { code: "bash", title: "Before editing", src: "lin inspect --format json > baseline.json" },
            { code: "bash", title: "After editing", src: "lin semver-check --baseline baseline.json" }
          ]
        },
        {
          id: "workspaces",
          h: "Multi-Package Workspaces",
          blocks: [
            { p: "When your project grows into multiple libraries and apps (for example <code>core</code>, <code>server</code>, and <code>client</code>), place a workspace <code>lin.toml</code> at the repository root:" },
            { code: "toml", title: "lin.toml (workspace root)", src: "[workspace]\nmembers = [\"core\", \"server\", \"client\"]" },
            { p: "Inherit dependencies from the root manifest. See <a href=\"#projects/shared\">sharing dependencies and a lockfile</a>." },
            { ul: [
              "<code>lin check</code> at the root checks every workspace member in order.",
              "<code>lin test</code> at the root compiles and runs all member test suites in parallel.",
              "<code>lin fetch</code> resolves dependencies for every member.",
              "<code>lin build server</code> builds a specific member package."
            ]}
          ]
        },
        {
          id: "fmt-doc-gen",
          h: "Formatter (fmt), Docs (doc) & Codegen (gen)",
          blocks: [
            { code: "bash", title: "Formatting, documentation, AI tooling, and source generation", src: "# Format files or entire directories in place, or verify in CI with --check\nlin fmt -w src\nlin fmt --check .\n\n# Inspect all 29 targets & capabilities, or clean build/test cache\nlin targets\nlin clean\n\n# Generate searchable HTML, Markdown, or compact LLM reference docs\nlin doc src -o docs_out\nlin doc src --format md -o docs_md\nlin doc --format llms -o llms.txt\n\n# Machine-readable JSON envelopes & built-in MCP server for AI coding agents\nlin check --format json\nlin inspect --format json\nlin mcp\n\n# Preview or emit generated code for @serde.Serializable structs\nlin gen src -o preview.gen.lin" }
          ]
        }
      ]
    },
    zh: {
      title: "命令行与包管理",
      lead: "全面掌握 lin 工具链的每一个子命令、零依赖交叉编译、lin.toml 清单配置、Git 依赖锁定（lin.lock）与多包工作区管理。",
      sections: [
        overview.zh,
        {
          id: "build-run-check",
          h: "检查、编译、运行与增量缓存",
          blocks: [
            { p: "只要当前目录存在 <code>lin.toml</code>，执行 <code>lin check</code>、<code>lin build</code> 或 <code>lin run</code> 时都可以省略路径参数，编译器会自动从 <code>lin.toml</code> 读取入口位置。" },
            { code: "bash", title: "日常开发构建命令", src: "# 1. 快速类型检查（CI 中推荐加 --deny-warnings 将警告视为错误）\nlin check\nlin check --deny-warnings\n\n# 2. 编译当前包，默认输出到 .lin/bin/<包名>\nlin build\n\n# 3. 编译单个文件或自定义输出路径\nlin build hello.lin -o hello\n\n# 4. 编译为可供 C/C++/Swift/Kotlin/Python/C# 调用的动态库或静态库\nlin build mylib --shared -o mylib.dll\nlin build mylib --static -o libmylib.a\n\n# 5. 开启零 libc 门禁或 bare 无运行时裸跑模式\nlin build . --target x86_64-linux --no-libc\nlin build fw --target thumbv7em-none --bare\n\n# 6. 跳过本地构建缓存强制重编，或编译并立即运行\nlin build --no-cache\nlin run ." },
            { p: "构建可复用已编译的模块。若产物出乎意料，保持目标和选项一致，进行一次<a href=\"#targets/cache\">跳过缓存的对照构建</a>。" }
          ]
        },
        {
          id: "cross-compile",
          h: "零外部工具链交叉编译与多目标构建",
          blocks: [
            { p: "Lin 内置的后端可以输出原生程序、归档库、固件和 Web 模块。用 <code>lin targets</code> 确认当前编译器支持的格式与运行时能力。具体命令见<a href=\"#targets\">构建与部署目标</a>。" },
            { table: [
              ["目标标识（--target）", "产物格式", "适用平台与特性"],
              ["<code>x86_64-windows</code> / <code>aarch64-windows</code>", "PE64（<code>.exe</code> / <code>.dll</code> / <code>.lib</code>）", "Windows x86_64 与 ARM64（COFF 静态库）"],
              ["<code>x86_64-linux</code> / <code>aarch64-linux</code> / <code>riscv64-linux</code> / <code>loongarch64-linux</code>", "静态 ELF64 / <code>.so</code> / <code>.a</code>", "默认零 libc 纯 syscall 静态单文件（Alpine / Scratch 通跑）"],
              ["<code>x86_64-freebsd</code> / <code>aarch64-freebsd</code>", "ELF64（FreeBSD ABI）/ <code>.so</code> / <code>.a</code>", "FreeBSD x86_64 与 ARM64"],
              ["<code>aarch64-macos</code>", "Mach-O 64 / <code>.dylib</code> / <code>.a</code>", "Apple Silicon macOS（16KB 页对齐 + Ad-hoc SHA-256 签名）"],
              ["<code>aarch64-android</code> / <code>x86_64-android</code>", "ELF64 <code>.so</code> / <code>.a</code>", "Android 16KB 对齐 Bionic 库（零 NDK）"],
              ["<code>aarch64-ohos</code> / <code>riscv64-ohos</code> / <code>loongarch64-ohos</code>", "ELF64 <code>.so</code> / <code>.a</code>", "OpenHarmony ARM64、RISC-V 64 与 LoongArch64 musl 原生库"],
              ["<code>aarch64-ios</code> / <code>aarch64-iossim</code>", "Mach-O 64 <code>.dylib</code> / <code>.a</code>", "iOS 与模拟器（<code>@rpath</code> + <code>__.SYMDEF</code>，零 Xcode）"],
              ["<code>wasm32-wasi</code> / <code>wasm32-none</code>", "WebAssembly（<code>.wasm</code>）", "WASI Preview 1 命令与独立模块，支持 GC，无线程"],
              ["<code>js</code> / <code>js-web</code> / <code>js-none</code>", "ES Module（<code>.mjs</code>）", "独立 JS 模块，与 WASM32 同构 ABI（Node.js 与浏览器直跑）"],
              ["<code>x86_64-uefi</code> / <code>aarch64-uefi</code> / <code>riscv64-uefi</code> / <code>loongarch64-uefi</code>", "PE32+（<code>.efi</code>）", "4 架构 64 位 UEFI 应用（<code>@Export(\"efi_main\")</code>，零外部链接器）"],
              ["<code>x86_64-none</code> / <code>aarch64-none</code> / <code>loongarch64-none</code>", "ELF64（<code>.elf</code>）", "64 位无宿主裸机内核（<code>@Export(\"_start\")</code>）"],
              ["<code>riscv32-none</code> / <code>riscv64-none</code> / <code>thumbv7em-none</code>", "ELF32/64（<code>.elf</code>）/ <code>.bin</code> / <code>.hex</code> / <code>.uf2</code>", "RISC-V 32/64 与 ARM Cortex-M 单片机裸机固件"]
            ]},
            { code: "bash", title: "桌面、移动端、Web 与单片机一键交叉编译", src: "# 在 Windows / macOS 上直出默认零 libc 静态 Linux 二进制：\nlin build . --target x86_64-linux\n\n# 无需 NDK / Xcode，直出移动端原生库：\nlin build mylib --target aarch64-android --shared\nlin build mylib --target aarch64-ios --static\n\n# 直出单片机裸机固件：\nlin build fw --target thumbv7em-none --bare\n\n# 逗号分隔，一条命令同时编译多个平台：\nlin build . --target x86_64-windows,x86_64-linux,aarch64-macos" },
            { callout: "tip", html: "<strong>零 libc 门禁：</strong><code>x86_64-linux</code> 全运行时程序默认即输出零 libc 静态 ELF64（仅在代码显式声明第三方 C <code>@Extern</code> 时自动回退到动态 <code>libc.so.6</code>）。在 <code>lin.toml</code> 中设置 <code>no_libc = true</code> 或传入 <code>--no-libc</code>，即可将意外引入的外部 C <code>@Extern</code> 拦截为编译错误。" },
            { p: "也可以在 <code>lin.toml</code> 的 <code>[package]</code> 中写明 <code>targets</code>，之后直接运行 <code>lin build</code> 就会自动产出全平台构建：" },
            { code: "toml", title: "lin.toml", src: "[package]\nname = \"myapp\"\nversion = \"0.1.0\"\ntargets = [\"x86_64-windows\", \"x86_64-linux\", \"aarch64-macos\"]" }
          ]
        },
        {
          id: "manifest-deps",
          h: "包管理：lin.toml 与 lin.lock",
          blocks: [
            { p: "工具链自带 <code>core</code> 和 <code>std</code>，分别提供底层原语和跨平台接口。<a href=\"https://github.com/lin-community/grove\">Grove</a> 由社区独立维护，提供常用的应用开发模块。请准备 Git 和 curl，在包含 <code>lin.toml</code> 的目录中从<a href=\"../../packages/#lin-community/grove\">公共索引</a>添加 Grove。" },
            { code: "bash", title: "查找和添加 Grove", src: "lin search grove\nlin info lin-community/grove\nlin add lin-community/grove" },
            { p: "完整的 <code>grove.datetime</code> 示例见<a href=\"#libraries/layers\">库的分层与导入</a>。" },
            { h3: "声明和管理依赖" },
            { p: "<code>lin add</code> 默认选择最高稳定版，将兼容约束写入 <code>lin.toml</code>，并在 <code>lin.lock</code> 锁定实际版本和提交。可用 <code>--as</code> 指定导入别名，用 <code>--version</code> 指定版本。执行 <code>lin remove grove</code> 移除依赖。" },
            { code: "toml", title: "lin.toml（依赖写法示例）", src: "[package]\nname = \"game_server\"\nversion = \"0.1.0\"\nentry = \"src\"          # 可选，默认为 src\n# 可选构建模式与门禁开关：\n# bare = true          # 无 GC / 无运行时裸跑模式（core / HAL / 单片机）\n# unsafe = true        # 包内函数体默认允许 unsafe 操作\n# shared = true        # 默认输出动态库（.dll / .so / .dylib）\n# static = true        # 默认输出静态库（.a / .lib）\n# no_libc = true       # 禁止因第三方 C @Extern 回退到动态 libc\n\n[dependencies]\n# 1. 静态包索引（owner/name）：源码中默认直接 `import log`\n\"alice/log\" = \"1.2.0\"\n# 同时引入另一位作者的同名库时，用包级别名区分：\nbob_log = { pkg = \"bob/log\", version = \"2.0.0\" }\n\n# 2. 本地同级包依赖\nprotocol = { path = \"../protocol\" }\n\n# 3. Git 远端依赖（支持 tag / branch / rev 与 subdir）\nmonorepo_pkg = { git = \"https://github.com/example/mono.git\", branch = \"main\", subdir = \"packages/math\" }\n\n# 4. 平台条件依赖（仅在对应 --target 下生效）\n[target.x86_64-windows.dependencies]\nwin_audio = { path = \"../win_audio\" }" },
            { h3: "拉取与锁定依赖" },
            { p: "将 <code>lin.lock</code> 提交到版本库，忽略 <code>.lin/</code>。<code>lin fetch</code> 和构建优先复用匹配的锁。项目之间通过 <code>$LIN_HOME/cache/pkg/</code> 共享固定提交的源码，命中锁时无需读取索引。<code>lin update</code> 重新检查索引与 Git 引用。两条命令都支持 <code>--target</code>。" },
            { p: "<code>1.2.3</code> 精确匹配。<code>^1.2.3</code> 允许升级到 2.0.0 之前，<code>^0.2.3</code> 允许升级到 0.3.0 之前，<code>^0.0.3</code> 保持在 0.0.3。<code>~1.2.3</code> 仅更新补丁版本。<code>*</code> 取最高稳定版。使用预发布版时显式写出版本，例如 <code>1.2.3-rc.1</code>。" },
            { code: "bash", title: "更新前后检查锁文件", src: "lin fetch\nlin update\ngit diff -- lin.lock" },
            { h3: "安装命令行工具" },
            { p: "一个包可以通过多个 <code>[[bin]]</code> 声明多个命令。用 <code>lin install owner/name</code> 安装全部命令，或用 <code>lin install owner/name --bin mytool</code> 只安装其中一个。<code>lin install --list</code> 列出已安装的工具，<code>lin uninstall mytool</code> 按命令名卸载。安装工具不会修改项目依赖。" },
            related(null, "3-3")
          ]
        },
        {
          id: "dependency-review",
          h: "追溯依赖与检查 API 变更",
          blocks: [
            { p: "<a href=\"#cli-packages/manifest-deps\">添加 Grove</a> 后，用别名查看项目通过哪些路径引用了它。要准备离线构建，可用 <code>lin vendor</code> 将已解析的依赖复制到项目中。" },
            { code: "bash", title: "追溯依赖并离线构建", src: "lin why grove\nlin vendor --locked\nlin build --offline --vendor" },
            { p: "测试专用工具可放在 <code>[dev-dependencies]</code> 中，可选功能可通过 <code>[features]</code> 分组。维护库时，改动公共 API 前先保存语义快照，改动后对比快照，检查是否引入破坏性变更。" },
            { code: "bash", title: "修改前保存快照", src: "lin inspect --format json > baseline.json" },
            { code: "bash", title: "修改后检查兼容性", src: "lin semver-check --baseline baseline.json" }
          ]
        },
        {
          id: "workspaces",
          h: "多包工作区（Workspace）",
          blocks: [
            { p: "当项目拆分为多个互相协作的包（例如 <code>core</code>、<code>server</code>、<code>client</code>）时，在仓库根目录放置一个工作区 <code>lin.toml</code>：" },
            { code: "toml", title: "lin.toml（仓库根目录）", src: "[workspace]\nmembers = [\"core\", \"server\", \"client\"]" },
            { p: "依赖可以从根清单继承。示例见<a href=\"#projects/shared\">共享依赖与锁</a>。" },
            { ul: [
              "在根目录运行 <code>lin check</code>：依次对所有成员包做类型检查。",
              "在根目录运行 <code>lin test</code>：自动并行编译并运行所有成员包的测试。",
              "在根目录运行 <code>lin fetch</code>：统一拉取所有成员包的依赖。",
              "运行 <code>lin build server</code>：单独编译某个指定成员包。"
            ]}
          ]
        },
        {
          id: "fmt-doc-gen",
          h: "格式化（fmt）、文档生成（doc）与代码生成（gen）",
          blocks: [
            { code: "bash", title: "常用辅助与 AI 工具链命令", src: "# 格式化文件或整个目录（-w 原地覆写，--check 用于 CI 校验）\nlin fmt -w src\nlin fmt --check .\n\n# 查看全部 29 个编译目标与能力位，或清理构建/测试缓存\nlin targets\nlin clean\n\n# 生成三栏式离线 HTML、Markdown 或紧凑 LLM 参考文档\nlin doc src -o docs_out\nlin doc src --format md -o docs_md\nlin doc --format llms -o llms.txt\n\n# 统一机器可读 JSON 输出与内置 MCP 服务（供 AI 编码 Agent 调用）\nlin check --format json\nlin inspect --format json\nlin mcp\n\n# 为标注了 @serde.Serializable 的结构体生成序列化源码\nlin gen src -o preview.gen.lin" }
          ]
        }
      ]
    }
  },
  projects,
  targets,
  tooling,
  {
    id: "testing-diagnostics",
    en: {
      title: "Testing and profiling",
      lead: "Write rock-solid unit tests with @Test, measure performance with @Bench baselines, catch concurrency bugs with --race, and generate CPU flamegraphs.",
      sections: [
        {
          id: "unit-testing",
          h: "Unit Testing (@Test & std.testing)",
          blocks: [
            { p: "Mark any test function with <code>@Test</code> (accepting <code>t: ^testing.Test</code> or zero arguments, typically in <code>*_test.lin</code> files) and use assertions on <code>t</code>:" },
            { code: "lin", title: "math_test.lin", src: "import std.testing\n\n@Test\nfun TestAddition(t: ^testing.Test) {\n\tt.Equal(2 + 2, 4)\n\tt.Assert(10 > 3)\n}" },
            { p: "Run tests across a single file, a package, or an entire workspace. Passed packages are cached automatically so re-running is nearly instant:" },
            { code: "bash", title: "Useful lin test commands", src: "# Run all tests in current package or workspace (parallel + cached)\nlin test\n\n# Show per-test PASS/FAIL timing in real time\nlin test -v\n\n# Run a single package or a single test by module.TestName\nlin test std.path\nlin test std.path.TestPathJoin -v\n\n# Filter tests by substring, list matching tests, or stop on first failure\nlin test -f Parse -v\nlin test --list\nlin test --fail-fast\n\n# Force re-run without cache, or control parallelism (-j)\nlin test --no-cache -j 8" }
          ]
        },
        {
          id: "test-tools",
          h: "Coverage, diagnostics and fuzzing",
          blocks: [
            { p: "Use <code>t.Snapshot</code> for a saved text result and <code>t.ForAll</code> for a property that should hold across generated inputs. To specify behavior in a separate file, see <a href=\"#ai-tools/contract\">contracts</a>." },
            { table: [
              ["Command", "What it checks"],
              ["<code>lin test --doc</code>", "Lin code blocks in doc comments"],
              ["<code>lin test --cover</code>", "Line and function coverage"],
              ["<code>lin test --race</code>", "Data races"],
              ["<code>lin test --memcheck</code>", "Memory errors and leaks in unmanaged allocations"],
              ["<code>lin test --ubsan</code>", "Null pointers, misaligned pointers and invalid shifts"],
              ["<code>lin fuzz --time 10s</code>", "Coverage-guided input mutations for each @Fuzz target"]
            ]}
          ]
        },
        snapshots.en,
        properties.en,
        fuzzing.en,
        coverage.en,
        {
          id: "benchmarking",
          h: "Microbenchmarks (@Bench & Baseline Comparison)",
          blocks: [
            { p: "Use <code>@Bench</code> with a <code>^testing.Bench</code> parameter to measure throughput and latency accurately. Wrap the timed work in <code>b.Iter(() => { ... })</code> and call <code>b.Keep(val)</code> so the optimizer doesn't discard your computation:" },
            { code: "lin", title: "sort_bench.lin", src: "import std.testing\n\n@Bench\nfun BenchSumLoop(b: ^testing.Bench) {\n\t// Setup code before b.Iter is excluded from timing\n\tlet data = [1, 2, 3, 4, 5, 6, 7, 8]\n\tb.SetBytes(data.Len() * 8)\n\tb.Iter(() => {\n\t\tvar total: I64 = 0\n\t\tfor x in data { total += x }\n\t\tb.Keep(total)\n\t})\n}" },
            { p: "Save a baseline before optimizing, then compare after your change to see exact speedup/regression percentages:" },
            { code: "bash", title: "Running & comparing benchmarks", src: "# Run benchmarks and save baseline \"before\"\nlin bench --save before\n\n# After making optimizations, compare against \"before\"\nlin bench --compare before\n\n# Customize sampling or export Markdown / JSON for PRs and reports\nlin bench --samples 15 --warmup 100ms --time 500ms --format md" }
          ]
        },
        {
          id: "race-detector",
          h: "Data Race Detector (--race)",
          blocks: [
            { p: "Concurrency bugs where two coroutines touch the same memory without a lock or channel are notoriously hard to reproduce. Pass <code>--race</code> to <code>lin test</code>, <code>lin run</code>, or <code>lin build</code> to instrument memory accesses and verify happens-before synchronization at runtime:" },
            { code: "bash", title: "shell", src: "lin test --race\nlin run app.lin --race" },
            { p: "When an unsynchronized race occurs, the program immediately prints a diagnostic report and exits with code <code>66</code>:" },
            { code: "text", title: "Example race report", src: "WARNING: DATA RACE\n  write at 0x00007ff74a1c2010 by coroutine #2\n  previous write by coroutine #1 (unsynchronized)" },
            { callout: "tip", html: "<strong>How to fix a data race:</strong> Protect the shared state with <code>Mutex[T]</code>, or pass ownership of data through a <code>Channel[T]</code> instead of mutating shared memory directly." }
          ]
        },
        {
          id: "cpu-profiling",
          h: "CPU Flamegraph Profiling (LIN_CPUPROF) & LIN_TIMING",
          blocks: [
            { p: "Every compiled native Lin program has a built-in low-overhead cooperative CPU sampler. Set the <code>LIN_CPUPROF</code> environment variable to capture folded stack traces without recompiling:" },
            { code: "bash", title: "Linux / macOS", src: "LIN_CPUPROF=cpu.folded ./myapp\n# Render an interactive SVG flamegraph (with inferno or FlameGraph):\ninferno-flamegraph cpu.folded > flame.svg" },
            { code: "powershell", title: "Windows (PowerShell)", src: "$env:LIN_CPUPROF = \"cpu.folded\"\n.\\myapp.exe\nRemove-Item Env:LIN_CPUPROF" },
            { p: "You can also drop <code>cpu.folded</code> straight into <a href=\"https://www.speedscope.app/\" target=\"_blank\" rel=\"noopener\">speedscope.app</a> in your browser to inspect hot functions interactively." },
            { h3: "Compiler phase timing (LIN_TIMING=1)" },
            { p: "Curious why a large package takes a certain time to compile? Run any build with <code>LIN_TIMING=1</code> to print per-phase milliseconds (lex/parse, typecheck, IR lowering, native codegen, and binary linking)." }
          ]
        },
        profiles.en
      ]
    },
    zh: {
      title: "测试与性能诊断",
      lead: "掌握 @Test 单元测试、@Bench 基准对比、--race 并发数据竞争检测，以及零重编的 LIN_CPUPROF 火焰图分析。",
      sections: [
        {
          id: "unit-testing",
          h: "单元测试（@Test 与 std.testing）",
          blocks: [
            { p: "在测试函数上方标注 <code>@Test</code>（可接收 <code>t: ^testing.Test</code> 参数或无参，通常放在 <code>*_test.lin</code> 文件中），配合 <code>t.Equal</code> / <code>t.Assert</code> 编写断言：" },
            { code: "lin", title: "math_test.lin", src: "import std.testing\n\n@Test\nfun TestAddition(t: ^testing.Test) {\n\tt.Equal(2 + 2, 4)\n\tt.Assert(10 > 3)\n}" },
            { p: "<code>lin test</code> 默认多核并行执行并带包级缓存，未改动过的测试包会秒级跳过：" },
            { code: "bash", title: "常用 lin test 命令", src: "# 运行当前包或整个 workspace 的全部测试（并行 + 缓存）\nlin test\n\n# 实时流式输出每个用例的 PASS/FAIL 与耗时\nlin test -v\n\n# 只跑某个模块或某单个测试用例（模块.测试名）\nlin test std.path\nlin test std.path.TestPathJoin -v\n\n# 按关键字过滤、仅列出用例、或遇到首个失败立即停止\nlin test -f Parse -v\nlin test --list\nlin test --fail-fast\n\n# 忽略缓存强制重跑，或指定并发数 -j\nlin test --no-cache -j 8" }
          ]
        },
        {
          id: "test-tools",
          h: "覆盖率、诊断与模糊测试",
          blocks: [
            { p: "可以用 <code>t.Snapshot</code> 比对文本快照，用 <code>t.ForAll</code> 检查生成的输入是否满足同一条性质。需要单独描述行为时，可参考<a href=\"#ai-tools/contract\">契约验证</a>。" },
            { table: [
              ["命令", "用途"],
              ["<code>lin test --doc</code>", "运行文档注释中的 Lin 代码块"],
              ["<code>lin test --cover</code>", "统计行覆盖率和函数覆盖率"],
              ["<code>lin test --race</code>", "检测数据竞争"],
              ["<code>lin test --memcheck</code>", "检测非托管内存的越界、释放后使用和泄漏"],
              ["<code>lin test --ubsan</code>", "检查空指针、未对齐指针和非法移位"],
              ["<code>lin fuzz --time 10s</code>", "为每个 @Fuzz 目标执行 10 秒覆盖率引导的模糊测试"]
            ]}
          ]
        },
        snapshots.zh,
        properties.zh,
        fuzzing.zh,
        coverage.zh,
        {
          id: "benchmarking",
          h: "性能基准测试（@Bench 与基线对比）",
          blocks: [
            { p: "使用 <code>@Bench</code> 与 <code>b: ^testing.Bench</code> 编写微基准测试。将待测逻辑放进 <code>b.Iter(() => { ... })</code>，并调用 <code>b.Keep(val)</code> 防止编译器把纯计算结果当成死代码优化掉：" },
            { code: "lin", title: "sort_bench.lin", src: "import std.testing\n\n@Bench\nfun BenchSumLoop(b: ^testing.Bench) {\n\t// b.Iter 之前的准备代码不计入耗时\n\tlet data = [1, 2, 3, 4, 5, 6, 7, 8]\n\tb.SetBytes(data.Len() * 8)\n\tb.Iter(() => {\n\t\tvar total: I64 = 0\n\t\tfor x in data { total += x }\n\t\tb.Keep(total)\n\t})\n}" },
            { p: "优化前先用 <code>--save</code> 保存一份基线，改完代码后用 <code>--compare</code> 直接对比涨跌百分比：" },
            { code: "bash", title: "运行与对比基准测试", src: "# 优化前保存基线 \"before\"\nlin bench --save before\n\n# 优化后与 \"before\" 基线对比\nlin bench --compare before\n\n# 自定义采样次数、预热时长，或导出 Markdown / JSON 报告\nlin bench --samples 15 --warmup 100ms --time 500ms --format md" }
          ]
        },
        {
          id: "race-detector",
          h: "并发数据竞争检测（--race）",
          blocks: [
            { p: "多个协程在没有加锁或同步的情况下同时读写同一块内存，会导致极难复现的随机 Bug。只需在 <code>lin test</code>、<code>lin run</code> 或 <code>lin build</code> 时加上 <code>--race</code>，编译器会自动插桩并在运行时检测竞争：" },
            { code: "bash", title: "shell", src: "lin test --race\nlin run app.lin --race" },
            { p: "一旦发现未同步的并发读写，程序会立即打印竞争报告并以退出码 <code>66</code> 终止：" },
            { code: "text", title: "数据竞争报告示例", src: "WARNING: DATA RACE\n  write at 0x00007ff74a1c2010 by coroutine #2\n  previous write by coroutine #1 (unsynchronized)" },
            { callout: "tip", html: "<strong>如何修复数据竞争：</strong>把共享数据放进 <code>Mutex[T]</code> 加锁访问，或者改为通过 <code>Channel[T]</code> 传递消息，避免多协程直接修改同一变量。" }
          ]
        },
        {
          id: "cpu-profiling",
          h: "CPU 火焰图采样（LIN_CPUPROF）与编译耗时分析",
          blocks: [
            { p: "Lin 编译出的原生程序内置轻量协作式 CPU 采样器，无需重新编译，运行前设置环境变量 <code>LIN_CPUPROF</code> 即可采集标准 folded 栈文件：" },
            { code: "bash", title: "Linux / macOS", src: "LIN_CPUPROF=cpu.folded ./myapp\n# 使用 inferno 或 FlameGraph 生成交互式 SVG 火焰图：\ninferno-flamegraph cpu.folded > flame.svg" },
            { code: "powershell", title: "Windows（PowerShell）", src: "$env:LIN_CPUPROF = \"cpu.folded\"\n.\\myapp.exe\nRemove-Item Env:LIN_CPUPROF" },
            { p: "也可以直接把生成的 <code>cpu.folded</code> 拖进浏览器里的 <a href=\"https://www.speedscope.app/\" target=\"_blank\" rel=\"noopener\">speedscope.app</a>，零安装即可交互式查看热点函数耗时占比。" },
            { h3: "编译阶段耗时分析（LIN_TIMING=1）" },
            { p: "想了解大型工程每个编译阶段花了多少毫秒？运行时设置 <code>LIN_TIMING=1</code> 即可输出词法语法、类型检查、IR、代码生成与链接各阶段耗时。" }
          ]
        },
        profiles.zh
      ]
    }
  },
  {
    id: "vscode-debug",
    en: {
      title: "Editors and debugging",
      lead: "Get full IDE autocomplete, live diagnostics, format-on-save, and step-by-step breakpoint debugging with GDB or CodeLLDB inside VS Code.",
      sections: [
        lsp.en,
        {
          id: "vscode-extension",
          h: "Installing the Lin VS Code Extension",
          blocks: [
            { p: "The official Lin extension has zero external npm dependencies and talks directly to the built-in <code>lin lsp</code> server. It provides syntax highlighting, live error squiggles, hover type signatures, go-to-definition, find all references, cross-file symbol rename, document formatting, and a workspace test runner." },
            { ol: [
              `Download <code>lin-&lt;ver&gt;-vscode.vsix</code> from <a href="${repo}/releases/latest" target="_blank" rel="noopener">GitHub Releases</a> (it is also bundled inside the release archive under <code>editors/</code>).`,
              "Install it from the terminal — or open VS Code, press <code>Ctrl+Shift+P</code>, and run <code>Extensions: Install from VSIX...</code>:"
            ]},
            { code: "bash", title: "shell", src: "code --install-extension lin-<ver>-vscode.vsix" },
            { h3: "Useful Extension Settings" },
            { table: [
              ["Setting", "Default", "Description"],
              ["<code>lin.executablePath</code>", "<code>\"\"</code> (auto)", "Custom path to <code>lin</code>. When empty, uses <code>lin</code> from <code>PATH</code>."],
              ["<code>lin.lsp.enable</code>", "<code>true</code>", "Enable live diagnostics, hover, and go-to-definition via <code>lin lsp</code>."],
              ["<code>lin.format.enable</code>", "<code>true</code>", "Enable <code>Format Document</code> and Format on Save via <code>lin fmt</code>."]
            ]},
            { callout: "tip", html: "<strong>Quick test shortcut:</strong> Press <code>Ctrl+Shift+P</code> and run <code>Lin: Run Workspace Tests</code> to execute tests directly in VS Code's integrated terminal." }
          ]
        },
        {
          id: "dwarf-how",
          h: "How Native Debugging Works in Lin",
          blocks: [
            { p: "Lin's native backend writes standard <strong>DWARF v4 debug info</strong> directly into compiled executables (PE64 on Windows, ELF64 on Linux, and Mach-O <code>__DWARF</code> on macOS) — including source file/line mappings, function symbols, stack frame bases, parameters, and local variable locations." },
            { p: "That means you don't need any extra compiler flags or special debug runtime: just run <code>lin build</code> and attach <strong>GDB</strong> or <strong>LLDB</strong>." }
          ]
        },
        {
          id: "vscode-debug-setup",
          h: "Step-by-Step: Breakpoint Debugging in VS Code",
          blocks: [
            { h3: "Step 1: Install a debugger extension for your OS" },
            { ul: [
              "<strong>Windows:</strong> Install the Microsoft <strong>C/C++</strong> extension (<code>ms-vscode.cpptools</code>) and make sure <code>gdb</code> is on your <code>PATH</code> (e.g. via MSYS2 / MinGW-w64 or LLVM).",
              "<strong>Linux:</strong> Install either <strong>C/C++</strong> (with system <code>gdb</code>) or <strong>CodeLLDB</strong> (<code>vadimcn.vscode-lldb</code>).",
              "<strong>macOS (Apple Silicon):</strong> Install the <strong>CodeLLDB</strong> extension (<code>vadimcn.vscode-lldb</code>) from the VS Code Marketplace."
            ]},
            { h3: "Step 2: Create .vscode/tasks.json (auto-build before launch)" },
            { p: "Create <code>.vscode/tasks.json</code> in your project root so pressing <code>F5</code> always compiles the latest code first:" },
            { code: "json", title: ".vscode/tasks.json", src: "{\n  \"version\": \"2.0.0\",\n  \"tasks\": [\n    {\n      \"label\": \"lin: build\",\n      \"type\": \"shell\",\n      \"command\": \"lin build . -o app\"\n    }\n  ]\n}" },
            { h3: "Step 3: Create .vscode/launch.json" },
            { p: "Create <code>.vscode/launch.json</code> and pick the configuration matching your platform:" },
            { code: "json", title: ".vscode/launch.json", src: "{\n  \"version\": \"0.2.0\",\n  \"configurations\": [\n    {\n      \"name\": \"Debug Lin (GDB - Windows)\",\n      \"type\": \"cppdbg\",\n      \"request\": \"launch\",\n      \"program\": \"${workspaceFolder}/app.exe\",\n      \"cwd\": \"${workspaceFolder}\",\n      \"MIMode\": \"gdb\",\n      \"preLaunchTask\": \"lin: build\"\n    },\n    {\n      \"name\": \"Debug Lin (GDB - Linux)\",\n      \"type\": \"cppdbg\",\n      \"request\": \"launch\",\n      \"program\": \"${workspaceFolder}/app\",\n      \"cwd\": \"${workspaceFolder}\",\n      \"MIMode\": \"gdb\",\n      \"preLaunchTask\": \"lin: build\"\n    },\n    {\n      \"name\": \"Debug Lin (CodeLLDB - macOS / Linux)\",\n      \"type\": \"lldb\",\n      \"request\": \"launch\",\n      \"program\": \"${workspaceFolder}/app\",\n      \"cwd\": \"${workspaceFolder}\",\n      \"preLaunchTask\": \"lin: build\"\n    }\n  ]\n}" },
            { h3: "Step 4: Set a breakpoint and press F5" },
            { ol: [
              "Open any <code>.lin</code> file and click in the left gutter next to a line number — a red dot (breakpoint) appears.",
              "Open the <strong>Run and Debug</strong> sidebar (<code>Ctrl+Shift+D</code>), select your OS configuration, and press <strong>F5</strong>.",
              "VS Code automatically runs <code>lin build . -o app</code>, launches the debugger, and pauses on your breakpoint.",
              "Use the debug toolbar to <strong>Step Over (F10)</strong>, <strong>Step Into (F11)</strong>, <strong>Continue (F5)</strong>, and inspect function arguments, local variables, and the Call Stack in the left panel."
            ]},
            { callout: "note", html: "<strong>Windows note:</strong> If VS Code reports <code>gdb not found</code>, add <code>\"miDebuggerPath\": \"C:/msys64/ucrt64/bin/gdb.exe\"</code> (your actual <code>gdb.exe</code> path) inside the Windows configuration in <code>launch.json</code>." }
          ]
        },
        {
          id: "cli-gdb-lldb",
          h: "Quick Reference: Debugging from the Terminal (GDB / LLDB)",
          blocks: [
            { p: "You can also debug any compiled Lin binary straight from the terminal:" },
            { code: "bash", title: "GDB session example", src: "lin build main.lin -o app\ngdb ./app\n\n# Inside GDB:\n(gdb) b main.lin:12     # set breakpoint at file:line\n(gdb) run               # start program\n(gdb) info locals       # inspect local variables\n(gdb) info args         # inspect function parameters\n(gdb) n                 # step over (next line)\n(gdb) s                 # step into function\n(gdb) bt                # print call stack (backtrace)\n(gdb) c                 # continue execution" }
          ]
        }
      ]
    },
    zh: {
      title: "编辑器与原生调试",
      lead: "手把手配置 Lin 官方 VS Code 插件与原生 DWARF 断点调试（GDB / CodeLLDB），实现实时诊断、保存格式化与按 F5 单步调试。",
      sections: [
        lsp.zh,
        {
          id: "vscode-extension",
          h: "安装与配置 Lin VS Code 插件",
          blocks: [
            { p: "官方 VS Code 插件零外部 npm 依赖，直接连接内置的 <code>lin lsp</code> 语言服务器，开箱提供语法高亮、实时错误波浪线、悬停类型签名提示、跨文件跳转定义、查找全部引用、跨文件重命名、保存自动格式化以及工作区一键测试。" },
            { ol: [
              `从 <a href="${repo}/releases/latest" target="_blank" rel="noopener">GitHub Releases</a> 下载 <code>lin-&lt;ver&gt;-vscode.vsix</code>（发行压缩包的 <code>editors/</code> 目录内也附带了同一文件）。`,
              "在终端执行安装命令——或者在 VS Code 里按 <code>Ctrl+Shift+P</code>，搜索并执行 <code>Extensions: Install from VSIX...</code> 选择该文件："
            ]},
            { code: "bash", title: "shell", src: "code --install-extension lin-<ver>-vscode.vsix" },
            { h3: "常用插件设置项" },
            { table: [
              ["配置项", "默认值", "说明"],
              ["<code>lin.executablePath</code>", "<code>\"\"</code>（自动）", "自定义 <code>lin</code> 路径；留空时默认使用 <code>PATH</code> 中的 <code>lin</code>。"],
              ["<code>lin.lsp.enable</code>", "<code>true</code>", "是否启用内置 <code>lin lsp</code>（实时报错、悬停提示、跳转定义）。"],
              ["<code>lin.format.enable</code>", "<code>true</code>", "是否启用 <code>lin fmt</code> 文档格式化与保存时自动格式化。"]
            ]},
            { callout: "tip", html: "<strong>一键跑测试：</strong>在 VS Code 中按 <code>Ctrl+Shift+P</code>，输入并执行 <code>Lin: Run Workspace Tests</code> 即可在内置终端运行全仓测试。" }
          ]
        },
        {
          id: "dwarf-how",
          h: "Lin 原生调试原理（内置 DWARF v4）",
          blocks: [
            { p: "Lin 原生后端编译时已直接写入标准的 <strong>DWARF v4 调试信息</strong>（覆盖 Windows PE64、Linux ELF64 与 macOS Mach-O <code>__DWARF</code> 段），完整包含源码文件与行号映射、函数符号、栈帧基址以及参数与局部变量位置。" },
            { p: "因此无需额外加编译开关，直接 <code>lin build</code> 产出的可执行文件就能配合 <strong>GDB</strong> 或 <strong>LLDB</strong> 断点调试。" }
          ]
        },
        {
          id: "vscode-debug-setup",
          h: "手把手配置 VS Code 断点调试",
          blocks: [
            { h3: "第 1 步：安装对应系统的调试器扩展" },
            { ul: [
              "<strong>Windows：</strong>在 VS Code 扩展商店安装微软官方 <strong>C/C++</strong> 插件（<code>ms-vscode.cpptools</code>），并确保本机已安装 <code>gdb</code>（例如通过 MSYS2 / MinGW-w64 安装）。",
              "<strong>Linux：</strong>安装 <strong>C/C++</strong>（配合系统 <code>gdb</code>）或 <strong>CodeLLDB</strong>（<code>vadimcn.vscode-lldb</code>）。",
              "<strong>macOS（Apple Silicon）：</strong>在 VS Code 扩展商店安装 <strong>CodeLLDB</strong> 插件（<code>vadimcn.vscode-lldb</code>）。"
            ]},
            { h3: "第 2 步：创建 .vscode/tasks.json（启动前自动编译）" },
            { p: "在项目根目录新建 <code>.vscode/tasks.json</code>，这样每次按 <code>F5</code> 调试前都会自动编译最新代码：" },
            { code: "json", title: ".vscode/tasks.json", src: "{\n  \"version\": \"2.0.0\",\n  \"tasks\": [\n    {\n      \"label\": \"lin: build\",\n      \"type\": \"shell\",\n      \"command\": \"lin build . -o app\"\n    }\n  ]\n}" },
            { h3: "第 3 步：创建 .vscode/launch.json" },
            { p: "新建 <code>.vscode/launch.json</code>，按你的操作系统选择对应的调试配置：" },
            { code: "json", title: ".vscode/launch.json", src: "{\n  \"version\": \"0.2.0\",\n  \"configurations\": [\n    {\n      \"name\": \"Debug Lin (GDB - Windows)\",\n      \"type\": \"cppdbg\",\n      \"request\": \"launch\",\n      \"program\": \"${workspaceFolder}/app.exe\",\n      \"cwd\": \"${workspaceFolder}\",\n      \"MIMode\": \"gdb\",\n      \"preLaunchTask\": \"lin: build\"\n    },\n    {\n      \"name\": \"Debug Lin (GDB - Linux)\",\n      \"type\": \"cppdbg\",\n      \"request\": \"launch\",\n      \"program\": \"${workspaceFolder}/app\",\n      \"cwd\": \"${workspaceFolder}\",\n      \"MIMode\": \"gdb\",\n      \"preLaunchTask\": \"lin: build\"\n    },\n    {\n      \"name\": \"Debug Lin (CodeLLDB - macOS / Linux)\",\n      \"type\": \"lldb\",\n      \"request\": \"launch\",\n      \"program\": \"${workspaceFolder}/app\",\n      \"cwd\": \"${workspaceFolder}\",\n      \"preLaunchTask\": \"lin: build\"\n    }\n  ]\n}" },
            { h3: "第 4 步：打断点并按 F5 启动调试" },
            { ol: [
              "打开任意 <code>.lin</code> 源码文件，用鼠标点击行号左侧空白处，出现红点即表示打好断点。",
              "切换到左侧 <strong>运行和调试（Run and Debug）</strong> 面板（快捷键 <code>Ctrl+Shift+D</code>），在顶部下拉框选择你对应系统的配置，按 <strong>F5</strong>。",
              "VS Code 会自动执行 <code>lin build . -o app</code> 编译程序，并停在你设置的断点处。",
              "使用顶部调试工具栏进行 <strong>单步跳过（F10）</strong>、<strong>单步进入（F11）</strong>、<strong>继续运行（F5）</strong>，并在左侧面板实时查看函数参数、局部变量值和调用堆栈（Call Stack）。"
            ]},
            { callout: "note", html: "<strong>Windows 常见问题：</strong>如果提示找不到 <code>gdb</code>，请在 <code>launch.json</code> 的 Windows 配置中显式加上一行 <code>\"miDebuggerPath\": \"C:/msys64/ucrt64/bin/gdb.exe\"</code>（替换为你本机 <code>gdb.exe</code> 的实际路径）。" }
          ]
        },
        {
          id: "cli-gdb-lldb",
          h: "补充：终端命令行调试速查（GDB / LLDB）",
          blocks: [
            { p: "如果习惯直接在终端里调试，也可以直接对编译产物启动 <code>gdb</code> 或 <code>lldb</code>：" },
            { code: "bash", title: "GDB 终端调试示例", src: "lin build main.lin -o app\ngdb ./app\n\n# 进入 GDB 后常用命令：\n(gdb) b main.lin:12     # 在指定文件与行号打断点\n(gdb) run               # 启动运行\n(gdb) info locals       # 查看当前函数的局部变量\n(gdb) info args         # 查看当前函数的参数\n(gdb) n                 # 单步跳过（下一行）\n(gdb) s                 # 单步进入函数内部\n(gdb) bt                # 查看完整调用栈（backtrace）\n(gdb) c                 # 继续运行到下一个断点" }
          ]
        }
      ]
    }
  },
  {
    id: "hot-update-and-packages",
    en: {
      title: "Hot Update & Package Index",
      lead: "Build and apply a patch to an existing native application, then prepare a package for the public index.",
      sections: [
        {
          id: "hot-update-optin",
          h: "Enabling --hot-update (Opt-In per Package)",
          blocks: [
            { p: "Choose the package to instrument, set <code>hot_update = true</code> and save the baseline metadata with its native build." },
            { code: "toml", title: "lin.toml", src: "[package]\nname = \"game_logic\"\nversion = \"0.1.0\"\nhot_update = true" },
            { code: "bash", title: "Build baseline & generate delta patch", src: "# 1. Build AOT baseline binary + ABI metadata snapshot:\nlin build --hot-update --emit-meta base.linmeta -o game .\n\n# 2. After fixing a bug, generate the .lbc patch for this baseline:\nlin patch --baseline base.linmeta --patch-id 1 -o fix_v1.lbc ." },
            { p: "Unchanged functions continue executing native code. The runtime interprets the changed functions in the patch without a JIT. Check the target’s deployment rules before distributing patches." }
          ]
        },
        {
          id: "hot-update-api",
          h: "Loading Patches, UI Reload Hooks & --watch",
          blocks: [
            { p: "Register a callback before loading the patch. If loading fails, report the error and return a nonzero exit code." },
            { code: "lin", title: "main.lin", src: loadPatch },
            { p: "During local development, run <code>lin run --hot-update --watch .</code> to automatically compile delta patches on file save and trigger <code>hot.OnReload</code> without restarting your process." }
          ]
        },
        patchLimits.en,
        {
          id: "package-index",
          h: "Static Package Index (owner/name)",
          blocks: [
            { p: "The <a href=\"../../packages/\">public Lin index</a> identifies packages by GitHub <code>owner/name</code>. Commit <code>lin.toml</code> at the root of a public repository. Use the repository name and a SemVer version. The description and license are optional. All dependencies, including target-specific ones, must resolve from the public index." },
            { code: "toml", title: "lin.toml", src: "[package]\nname = \"demo\"\nversion = \"0.1.0\"\nentry = \"src\"\ndescription = \"A small Lin library\"\nlicense = \"Apache-2.0\"" },
            { code: "bash", title: "Check and publish", src: "lin publish --dry-run\nlin publish" },
            { p: "Both commands check the working tree, tags, types and tests. Publishing uses your Git credentials and pushes the exact version tag, such as <code>0.1.0</code>, to origin. Follow the registration link once. After approval the index checks for new tags periodically. Allow time for the index build and deployment. Publish corrections under a new version." }
          ]
        }
      ]
    },
    zh: {
      title: "线上热更新与包索引",
      lead: "为已有原生应用制作、加载和回退补丁。了解包发布前的检查和公共索引收录方式。",
      sections: [
        {
          id: "hot-update-optin",
          h: "按包开启 --hot-update 与产出差量补丁",
          blocks: [
            { p: "按包开启热更新，在 <code>lin.toml</code> 中设置 <code>hot_update = true</code>。用 <code>--hot-update --emit-meta</code> 将基线元数据与原生产物一起保存。" },
            { code: "toml", title: "lin.toml", src: "[package]\nname = \"game_logic\"\nversion = \"0.1.0\"\nhot_update = true" },
            { code: "bash", title: "构建基线并生成差量补丁", src: "# 1. 构建原生 AOT 基线并导出 ABI 快照：\nlin build --hot-update --emit-meta base.linmeta -o game .\n\n# 2. 修复业务逻辑后，生成带 ABI 静态校验与 SHA-256 校验的差量 .lbc 补丁：\nlin patch --baseline base.linmeta --patch-id 1 -o fix_v1.lbc ." },
            { p: "未变更的函数继续执行原生代码。运行时解释执行补丁里变更的函数，不需要 JIT。分发补丁前请确认目标平台的部署规则。" }
          ]
        },
        {
          id: "hot-update-api",
          h: "运行时加载、UI 刷新钩子与 --watch",
          blocks: [
            { p: "加载补丁前先注册回调。加载成功时，回调打印补丁编号。失败时，程序报告错误并以非零状态退出。" },
            { code: "lin", title: "main.lin", src: loadPatch },
            { p: "开发阶段可直接运行 <code>lin run --hot-update --watch .</code>，保存代码时自动增量生成补丁并通知运行中的进程热重载、触发 <code>hot.OnReload</code> 刷新 UI。" }
          ]
        },
        patchLimits.zh,
        {
          id: "package-index",
          h: "静态包索引（owner/name）",
          blocks: [
            { p: "向 <a href=\"../../packages/\">Lin 公共索引</a> 发布时，包名由 GitHub 的 <code>owner/name</code> 确定。在公开仓库根目录提交 <code>lin.toml</code>。包名应与仓库名一致，版本采用 SemVer，描述和许可证可选。包括各平台依赖在内，发布包只能引用公共索引中可解析的依赖。" },
            { code: "toml", title: "lin.toml", src: "[package]\nname = \"demo\"\nversion = \"0.1.0\"\nentry = \"src\"\ndescription = \"A small Lin library\"\nlicense = \"Apache-2.0\"" },
            { code: "bash", title: "检查和发布", src: "lin publish --dry-run\nlin publish" },
            { p: "两条命令都会检查工作区、远端标签、类型和测试。正式发布使用已有 Git 凭据向 origin 推送与版本同名的标签（例如 <code>0.1.0</code>）。首次发布后按提示提交登记申请。审核通过后，索引定期检查新标签，实际收录时间取决于索引构建与部署。修复已发布版本时请提升版本号并推送新标签。" }
          ]
        }
      ]
    }
  },
  {
    id: "ai-tools",
    en: {
      title: "AI tools and contracts",
      lead: "Connect an assistant to Lin’s built-in MCP server, inspect project APIs and use a failing input to guide a fix.",
      sections: [
        {
          id: "mcp",
          h: "Connect with `lin mcp`",
          blocks: [
            { p: "<a href=\"#getting-started/install\">Install Lin</a> first. In a client that supports MCP over stdio, set the command to <code>lin</code>, the argument to <code>mcp</code> and the working directory to your project root. The client starts the server locally." },
            { code: "json", title: "For clients that use mcpServers", src: mcpConfig },
            { p: "If you already have other servers configured, merge just the <code>lin</code> entry. Use the full path to the executable if your client cannot find it. Once connected, check the <a href=\"#ai-tools/workflow\">list of tools</a> in the client." },
            { p: "In a trusted project, start with a read-only request." },
            { code: "text", title: "First prompt for your assistant", src: "Inspect this project with lin_inspect and look up std.json with lin_llms.\nRun lin_check. Summarize any problems and list the files involved.\nLeave the code unchanged." }
          ]
        },
        agentFlow.en,
        {
          id: "contract",
          h: "Specify the bounds of a progress bar",
          blocks: [
            { callout: "tip", html: "Contract verification is optional. You can use MCP to inspect APIs and run tests without a contract. Both <code>lin spec</code> and <code>lin_spec_verify</code> are experimental." },
            { p: "A progress bar must stay between 0 and 100. Create a library, keep the generated files and add these two files in <code>src</code>." },
            { code: "bash", title: "Create the project", src: initProgress },
            { code: "lins", title: "src/progress.lins", src: contract },
            { p: "<code>policy</code> rules out unsafe operations, file access and networking. <code>domain</code> sets the range of generated inputs. <code>ensures</code> constrains the return value, and <code>examples</code> gives two exact input and output pairs." },
            { code: "lin", title: "src/progress.lin", src: original },
            { p: "This first implementation handles only the upper bound. Check the signature and static policy, then record the reviewed contract in a lockfile." },
            { code: "bash", title: "Run in the progress directory", src: lockProgress },
            { p: "<code>.lins.lock</code> records contract hashes. Editing a contract while keeping its lockfile triggers <code>SPEC008</code>. Review changes to both files together. Run only checks and verification in CI, and regenerate the lockfile when your team approves a change to the rules." },
            related("ex-contract", "appendix-c")
          ]
        },
        {
          id: "verify",
          h: "Use a counterexample to fix the code",
          blocks: [
            { code: "bash", title: "Reproduce with a fixed seed", src: verifyCommand },
            { p: "Both handwritten examples pass. A generated test supplies <code>-50</code> and gets <code>-50</code> back. That violates the lower bound, so verification fails with <code>SPEC007</code>. An assistant gets the same counterexample over MCP." },
            { code: "json", title: "lin_spec_verify · counterexample", src: failure },
            { code: "text", title: "Ask your assistant for a fix", src: "Run lin_spec_verify on this package with seed 42.\nUse the counterexample to fix only src/progress.lin. Keep the contract and lockfile intact.\nVerify again with the same seed. Report the change and the example and generated test counts." },
            { p: "Check the lower bound first, save the file and rerun the same command." },
            { code: "lin", title: "src/progress.lin", src: corrected },
            { code: "bash", title: "Verify again", src: verifyCommand },
            { p: "This run reports <code>passed</code> and <code>lockedHashMatch</code> is <code>true</code>. Both examples and 500 generated tests pass. The result covers the inputs tested. Add further constraints or tests for other behavior you care about." },
            { p: "Run the two functions below to compare their output in the browser. Run <code>lin spec verify</code> locally to check the full contract." },
            { code: "lin", title: "Compare both versions", src: compareProgress }
          ]
        },
        specControls.en,
        {
          id: "audit",
          h: "Review changes with `lin audit`",
          blocks: [
            { p: "<code>lin audit</code> independently checks unsafe operations, external symbols and capability boundaries. It also checks declarations such as <code>@audit.NoAlloc</code>, <code>@audit.NoBlocking</code> and <code>@audit.NoUnsafe</code>." },
            { code: "bash", title: "Check code, preview fixes and export the audit", src: "lin lint\nlin fix --diff\nlin audit --format json" },
            { p: "An MCP assistant can call <code>lin_audit</code> and pass <code>dry_run: true</code> to <code>lin_fix</code> to preview fixes for supported diagnostics. Logic bugs like the missing lower bound need a change to the implementation guided by the contract." }
          ]
        }
      ]
    },
    zh: {
      title: "AI 协作与契约验证",
      lead: "接入 Lin 内置的 MCP 服务，让助手从当前项目查接口、运行检查，并根据一条具体的失败输入修复代码。",
      sections: [
        {
          id: "mcp",
          h: "接入 `lin mcp`",
          blocks: [
            { p: "先<a href=\"#getting-started/install\">安装 Lin</a>。对于支持 stdio 的 MCP 客户端，将启动命令设为 <code>lin</code>，参数设为 <code>mcp</code>，工作目录指向项目根目录。客户端会自动启动本地进程。" },
            { code: "json", title: "使用 mcpServers 格式的客户端", src: mcpConfig },
            { p: "如果已有其他服务，只需合并 <code>lin</code> 一项。若客户端找不到命令，请改用 Lin 可执行文件的完整路径。连接后，可对照<a href=\"#ai-tools/workflow\">工具清单</a>检查客户端。" },
            { p: "在可信项目里，可以先让助手完成一次只读检查。" },
            { code: "text", title: "发给助手的第一条指令", src: "先用 lin_inspect 查看当前项目，再用 lin_llms 查询 std.json。\n用 lin_check 检查类型，总结问题及对应文件。先不要修改代码。" }
          ]
        },
        agentFlow.zh,
        {
          id: "contract",
          h: "写一份进度条契约",
          blocks: [
            { callout: "tip", html: "契约验证是可选的。即使没有契约，AI 助手也可以通过 MCP 查阅接口、运行测试。<code>lin spec</code> 和 <code>lin_spec_verify</code> 仍处于实验阶段。" },
            { p: "进度条只能显示 0 到 100 之间的值。先创建示例库，保留生成的文件，在 <code>src</code> 里新增下列两个文件。" },
            { code: "bash", title: "新建项目", src: initProgress },
            { code: "lins", title: "src/progress.lins", src: contract },
            { p: "<code>policy</code> 禁用不安全操作、文件和网络访问。<code>domain</code> 指定生成输入的范围，<code>ensures</code> 约束返回值，<code>examples</code> 给出两组确定的输入和输出。" },
            { code: "lin", title: "src/progress.lin", src: original },
            { p: "这版实现只处理了上限。先检查签名和静态策略，再把审查过的契约写入锁文件。" },
            { code: "bash", title: "在 progress 目录执行", src: lockProgress },
            { p: "<code>.lins.lock</code> 记录契约的哈希。保留原锁文件时，修改契约会触发 <code>SPEC008</code>。将契约和锁文件一起纳入代码审查，CI 中只执行检查与验证。只有团队确认规则变化后才重新生成锁文件。" },
            related("ex-contract", "appendix-c")
          ]
        },
        {
          id: "verify",
          h: "根据反例修复并复验",
          blocks: [
            { code: "bash", title: "用固定种子复现", src: verifyCommand },
            { p: "手写的两个样例都能通过。生成测试用 <code>-50</code> 调用函数，却得到了 <code>-50</code>。这违反了返回值非负的约束，验证以 <code>SPEC007</code> 失败。助手通过 MCP 也能拿到这条反例。" },
            { code: "json", title: "lin_spec_verify · counterexample", src: failure },
            { code: "text", title: "让助手按原契约修复", src: "用 lin_spec_verify 验证当前包，seed 设为 42。\n根据反例只修改 src/progress.lin，保留契约和锁文件。\n使用同一种子复验，报告修改内容、样例数和生成测试数。" },
            { p: "在函数开头补上下限检查，保存后再次执行相同的验证命令。" },
            { code: "lin", title: "src/progress.lin", src: corrected },
            { code: "bash", title: "复验", src: verifyCommand },
            { p: "本次复验结果为 <code>passed</code>，<code>lockedHashMatch</code> 为 <code>true</code>。两个样例和 500 次生成测试均通过。这个结果覆盖本次测试的输入，其他行为仍需通过补充契约或测试来约束。" },
            { p: "下面可在浏览器里直接比较两版函数。要验证完整契约，请在本地运行 <code>lin spec verify</code>。" },
            { code: "lin", title: "比较修复前后", src: compareProgress }
          ]
        },
        specControls.zh,
        {
          id: "audit",
          h: "在审查中使用 `lin audit`",
          blocks: [
            { p: "<code>lin audit</code> 可以独立审查不安全操作、外部符号和能力边界，并检查 <code>@audit.NoAlloc</code>、<code>@audit.NoBlocking</code>、<code>@audit.NoUnsafe</code> 等声明。" },
            { code: "bash", title: "检查问题、预览修复、导出审计结果", src: "lin lint\nlin fix --diff\nlin audit --format json" },
            { p: "MCP 助手可以调用 <code>lin_audit</code>，也可以给 <code>lin_fix</code> 传入 <code>dry_run: true</code> 预览可自动修复的诊断。进度条这类业务错误需要结合契约修改实现。" }
          ]
        }
      ]
    }
  },
  commands
].map((chapter, i) => ({ ...chapter, num: String(i + 1).padStart(2, "0") }));
