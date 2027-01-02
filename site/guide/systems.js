import { chapter, example, p, related, table, topic } from "./topic.js";

export const environment = topic("environment", "确认版本与诊断安装", "Versions and installation diagnostics",
  p("先确认终端调用的编译器。`lin doctor` 会检查工具链和系统库。如果编辑器的报错和终端不同，比较版本、项目目录与 PATH。Bash 可用 `command -v lin`，PowerShell 用 `Get-Command lin`。",
    "Start by identifying the compiler on PATH. `lin doctor` checks toolchains and the sysroot. If editor and terminal diagnostics differ, compare versions, project directories and PATH. Try `command -v lin` in Bash or `Get-Command lin` in PowerShell."),
  example("bash", "CLI", `lin version
lin doctor
lin toolchain list
lin help build`),
  p('本手册跟随主干，旧版本的命令与目标可能不同。通过<a href="#commands/toolchain">工具链管理</a>并排安装版本，按<a href="#projects/toolchain">项目要求</a>选择编译器，或用<a href="#commands/self">自更新</a>更新当前安装。查阅语言规范和 API 时选择与项目匹配的版本。',
    'This guide follows the main branch. Commands and targets can differ in older releases. Use <a href="#commands/toolchain">toolchain management</a> for side-by-side installs, follow the <a href="#projects/toolchain">project requirement</a> or use <a href="#commands/self">self update</a> for the active installation. Select the version matching your project in the specification and API docs.'));

export const pointers = topic("unsafe-pointers", "裸指针与分配器", "Raw pointers and allocators",
  p("优先用值、数组或切片传递数据。需要与外部缓冲区或分配器交互时，把指针操作收进小范围的 `unsafe` 块。进入之前先确定元素个数、对齐和所有权。`unsafe` 不会替你检查这些前提。",
    "Pass values, arrays or slices when possible. When interacting with an external buffer or allocator, keep pointer operations inside a small `unsafe` block. Establish the element count, alignment and ownership first. The block leaves these preconditions to you."),
  example("lin", "buffer.lin", `import core.alloc

pub fun Main() -> I64 {
    unsafe {
        let p = alloc.Alloc[I64](2)
        defer alloc.Free(p)
        p[0] = 42
        p[1] = 100
        Println("sum = \${p[0] + p[1]}")
    }
    0
}`),
  p("`*T` 按元素步长索引，不附带长度。这里只能访问下标 0 和 1。`defer` 在函数退出时释放一次。需要显式处理分配失败时选 `alloc.TryAlloc[T]`，先匹配 `?*T`。使用自定义分配器时让同一个分配器释放。",
    "`*T` indexes in element strides and carries no length. Only indices 0 and 1 are valid here. `defer` frees the buffer once on function exit. To handle allocation failure explicitly, use `alloc.TryAlloc[T]` and match the `?*T` first. Release custom allocations through their original allocator."),
  related("unsafe-alloc", "10-2"));

export const ffi = topic("c-ffi", "调用 C 与保持对象存活", "Calling C and keeping objects alive",
  p("`@Extern` 描述外部符号、库和调用约定。示例针对提供 libc 的原生环境。`puts` 要求以 NUL 结尾的字符串并可能阻塞。我们用 `unsafe fun` 把调用前提留在接口上。",
    "`@Extern` describes a foreign symbol, library and calling convention. This example targets a native environment with libc. `puts` expects a NUL-terminated string and may block. `unsafe fun` records the caller’s obligation in the interface."),
  example("lin", "puts.lin", `@Extern(symbol: "puts", lib: "c", blocking: true)
unsafe fun c_puts(s: *U8) -> I32

pub fun Main() -> I64 {
    let msg = "Hello from Lin!\\0"
    fixed (msg) {
        unsafe {
            if c_puts(msg.AsPtr()) < 0 { return 1 }
        }
    }
    0
}`),
  p("`fixed` 在词法作用域内保持托管对象存活。若外部库要在返回后保留指针，调用前就要约定复制或所有权转移，不能依靠此块延长存活期。`core.ffi` 提供 C 类型别名、`CStr` 和 `CFunc[F]`。`F16`、`I128` 和 `U128` 不能直接按值穿过 C ABI。",
    "`fixed` keeps a managed owner alive for the lexical scope. If foreign code retains the pointer after returning, arrange a copy or an ownership transfer before the call. `core.ffi` provides C type aliases, `CStr` and `CFunc[F]`. `F16`, `I128` and `U128` cannot cross the C ABI directly by value."),
  p('导出方向使用 `@Export`。在 x86_64 上根据对端约定选择 `abi: "c"`、`"win64"` 或 `"sysv64"`。参见<a href="#targets/artifacts">生成可链接的库</a>。',
    'Use `@Export` in the other direction. On x86_64, select `abi: "c"`, `"win64"` or `"sysv64"` to match the caller. See <a href="#targets/artifacts">building linkable libraries</a>.'),
  related("intrinsics", "10-3"));

export const layout = topic("layout", "类型布局与对齐", "Layout and alignment",
  p("跨语言传结构体时，先明确字段顺序、大小与对齐。用 `@ReprC` 描述 C 布局，并在各目标上核对 `SizeOf`、`AlignOf` 和 `OffsetOf`。字段字节数相加未必等于结构体大小。",
    "For a structure shared across languages, agree on field order, size and alignment. Select C layout with `@ReprC` and check `SizeOf`, `AlignOf` and `OffsetOf` on each target. Padding can make the structure larger than its fields."),
  example("lin", "layout.lin", `@ReprC
struct Header {
    pub kind: U8
    pub size: U32
}

pub fun Main() -> I64 {
    Println("size=\${SizeOf[Header]()} align=\${AlignOf[Header]()}")
    Println("offset=\${OffsetOf[Header]("size")}")
    0
}`),
  p("例如在 x86_64 Windows 上，这里大小为 8、对齐为 4、第二个字段偏移为 4。`@Packed` 可消除字段间填充，未对齐地址需用 `core.mem.ReadUnaligned` 和 `WriteUnaligned`。`@Union` 的成员共享存储，读取前由调用方确认当前有效的字段。",
    "On x86_64 Windows this has size 8, alignment 4 and a second-field offset of 4. `@Packed` can remove padding. Use `core.mem.ReadUnaligned` and `WriteUnaligned` for unaligned addresses. Members of an `@Union` share storage. Confirm which field is valid before reading."),
  related("intrinsics", "10-4"));

export const assembly = topic("assembly", "内嵌汇编的输入与输出", "Inline assembly operands",
  p("在原生 x86_64 环境执行 `lin run add.lin`。先让 `sum` 取得 `a` 的值，再由一条指令把 `b` 加进去。其他架构使用相同签名的 Lin 实现。可用 `lin check add.lin --target aarch64-linux` 检查这个分支。",
    "Run `lin run add.lin` on an x86_64 host. Start `sum` at `a` and add `b` with one instruction. Other architectures use the same signature with a Lin implementation. Check this branch with `lin check add.lin --target aarch64-linux`."),
  example("lin", "add.lin", `@When(BuildTarget.ARCH == .X86_64)
fun Add(a: U64, b: U64) -> U64 {
    var sum = a
    unsafe {
        asm(var sum, b, "cc", .Pure) {
            add \${sum}, \${b}
        }
    }
    sum
}

@When(BuildTarget.ARCH != .X86_64)
fun Add(a: U64, b: U64) -> U64 { a + b }

pub fun Main() -> I64 {
    Println("sum = \${Add(19, 23)}")
    0
}`),
  p("`asm` 只允许出现在 `unsafe` 上下文。`b` 是输入，`var sum` 同时读写。只写操作数用 `out`，目标必须是可变变量。模板里的 `${sum}` 和 `${b}` 由编译器替换为寄存器。`\"cc\"` 告知编译器标志位会改变。",
    "Use `asm` inside an `unsafe` context. `b` is an input and `var sum` is read and written. Use `out` for a write-only operand and supply a mutable binding. The compiler substitutes registers for `${sum}` and `${b}`. The `\"cc\"` clobber declares changes to condition flags."),
  p("默认按有副作用的汇编处理。只有结果完全取决于输入且没有其他可见副作用时才使用 `.Pure`。访问未在操作数中描述的内存时声明 `\"memory\"`，它不能与 `.Pure` 共用。各后端支持的指令不同，最终用目标构建确认编码。遇到 `BE002` 时先核对架构、指令与操作数。",
    "Assembly is volatile by default. Use `.Pure` only for a result determined by inputs with no other observable side effects. Declare `\"memory\"` for implicit memory access. It cannot be combined with `.Pure`. Build for the actual target to verify instruction support. For `BE002` check the architecture, instruction and operands."),
  related("when-target", "10-4"));

export const runtime = topic("memory", "托管内存与资源生命周期", "Managed memory and resource lifetimes",
  p("`box`、集合和闭包可能持有托管对象。原生运行时采用并发标记，WASM 和 JS 目标支持增量回收。GC 根据可达性回收托管内存，具体回收时机不构成程序的执行顺序保证。",
    "Boxes, collections and closures may keep managed objects alive. The native runtime uses concurrent marking. WASM and JS targets support incremental collection. Collection is based on reachability and its timing provides no ordering guarantee."),
  p("文件、连接和手动分配的缓冲区都有独立生命周期。打开文件后立刻登记 `defer`，先完成所有借用再关闭。切片是视图，返回切片前确认底层存储能活到调用者使用结束。",
    "Files, connections and manually allocated buffers have separate lifetimes. Defer cleanup immediately after acquisition and finish all borrows before closing. A slice is a view. Before returning one, ensure its backing storage outlives the caller’s use."),
  p('查看 `std.runtime.ReadGcStats()` 可了解托管堆，用<a href="#testing-diagnostics/profiles">分配剖析</a>进一步定位来源。写热点函数时可让调用方传入缓冲区，配合 `@NoGc` 约束调用链。',
    'Inspect the managed heap with `std.runtime.ReadGcStats()` and use <a href="#testing-diagnostics/profiles">allocation profiles</a> to trace sources. For a hot function, consider a caller-provided buffer and a `@NoGc` call chain.'),
  related("nogc", "9-3"));

export const lsp = topic("language-server", "编辑器与浏览器里的 LSP", "LSP in editors and the browser",
  p('`lin lsp` 通过标准输入输出与编辑器通信。其他支持 LSP 的编辑器可把命令设为 `lin`，参数为 `["lsp"]`，以含 `lin.toml` 的目录为项目根。打开 `.lin` 文件后尝试补全、悬停、定义跳转和格式化。',
    '`lin lsp` communicates with editors over standard input and output. In another LSP client, set the command to `lin`, arguments to `["lsp"]` and the project root to the directory with `lin.toml`. Try completion, hover, go to definition and formatting in a `.lin` file.'),
  p("用 `workspace/symbol` 按名称查找工作区符号。对有自动修复的诊断，编辑器可以通过 `textDocument/codeAction` 请求快速修复，先预览差异再应用。连续输入时服务会合并短时间内的变化，再更新诊断。",
    "Use `workspace/symbol` to find symbols by name across the workspace. Editors can request quick fixes for supported diagnostics via `textDocument/codeAction`. Review the changes before applying them. The server batches rapid edits before refreshing diagnostics."),
  p('在 <a href="../tour/index.html">Tour</a> 内直接修改右侧示例，用 Ctrl + Space 请求补全，Ctrl / ⌘ + Enter 运行。浏览器使用 WASM 语言服务和虚拟文件系统。若本地项目有额外依赖，需要在本地打开项目才能解析这些包。',
    'Edit the example inside the <a href="../tour/index.html">Tour</a>. Use Ctrl + Space for completion and Ctrl / ⌘ + Enter to run. The browser uses a WASM language service and virtual file system. Open your project locally to resolve its extra dependencies.'),
  p("跳转或诊断异常时先在同一目录执行 `lin check --include-tests`。只在编辑器报错时检查服务日志、运行路径和工作区根目录。外部客户端负责启动服务，不需要手工在终端保持一个实例。",
    "If navigation or diagnostics look wrong, run `lin check --include-tests` in the same directory. For editor-only issues check server logs, the executable path and the workspace root. The client starts its own server process."));

const exportExample = example("lin", "inc.lin", `@Export("inc")
pub fun Inc(n: I32) -> I32 { n + 1 }`);

export const targets = chapter("targets", "构建与部署目标", "Builds and deployment",
  "从交付物倒推构建选项。可执行文件有入口函数，库和 Web 模块通过导出符号与宿主交互，固件还需要符合硬件的入口和内存布局。",
  "Choose options for the artifact you need. Executables use an entry point, libraries and web modules expose symbols to a host, and firmware needs an entry point and layout that match its hardware.",

  topic("artifacts", "可执行程序与原生库", "Executables and native libraries",
    p('应用从 `Main` 开始，`lin build` 只编译，`lin run` 还会执行。`--target` 决定架构和系统，`-o` 命名产物。用 <a href="#cli-packages/cross-compile">目标列表</a>核对可用组合。',
      'Applications start at `Main`. `lin build` compiles and `lin run` also executes. Select architecture and system with `--target` and name the artifact with `-o`. Check the <a href="#cli-packages/cross-compile">target list</a> for combinations.'),
    example("bash", "CLI", `lin build . --target x86_64-linux --no-libc -o server
lin build . --target x86_64-windows,aarch64-macos`),
    p("现在创建一个单独的 `inc.lin`。这个库没有 `Main`，它导出一个具名函数。保持两端参数宽度、符号名和调用约定一致。",
      "Create a separate `inc.lin`. This library exports a named function and has no `Main`. Match argument widths, symbol names and calling conventions at both ends."),
    exportExample,
    example("bash", "CLI", `lin build inc.lin --shared --target x86_64-windows -o inc.dll
lin build inc.lin --shared --target aarch64-android -o libinc.so
lin build inc.lin --static --target aarch64-ios -o libinc.a`),
    p("`--shared` 生成动态库，`--static` 生成静态归档。要在移动端使用，把产物链接到相应宿主应用，再完成应用打包、签名和设备测试。",
      "`--shared` produces a dynamic library and `--static` a static archive. Link the chosen output into the host application, then package, sign and test the app on its devices."),
    related("intrinsics", "10-3")),

  topic("web", "ES 模块与 WebAssembly", "ES modules and WebAssembly",
    p('继续使用<a href="#targets/artifacts">上一节的 inc.lin</a>，分别导出 ES 模块和无 WASI 依赖的 WASM 模块。两种产物都向宿主提供 `inc`。`--sourcemap` 同时输出 `.mjs.map`。',
      'Reuse <a href="#targets/artifacts">inc.lin from the previous section</a> to export an ES module and a WASM module without WASI dependencies. Both expose `inc` to the host. `--sourcemap` also writes an `.mjs.map` file.'),
    example("bash", "CLI", `lin build inc.lin --target js --sourcemap -o inc.mjs
lin build inc.lin --target wasm32-none -o inc.wasm`),
    example("js", "host.mjs", `import { inc } from "./inc.mjs";

const response = await fetch("./inc.wasm");
const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
console.log(inc(41), instance.exports.inc(41));`),
    p("在同一 HTTP 目录提供这三个文件，从网页以 `type=\"module\"` 加载 `host.mjs`，控制台应显示 `42 42`。这个函数只传整数。传递文本或批量数据时，先约定编码、偏移量、长度和线性内存的所有权。",
      "Serve the three files in the same HTTP directory and load `host.mjs` using `type=\"module\"` in a page. Expect `42 42` in the console. This function takes integers only. Agree on encoding, offsets, lengths and linear memory ownership before passing text or buffers."),
    p("有 `Main` 的 WASI 命令可用 `lin run . --target wasm32-wasi` 试跑。WASI 文件访问受宿主授权限制。`wasm32-none` 与 `js-none` 缺少原生文件和线程能力。可用 `BuildTarget.HAS_THREADS` 等常量选择实现。",
      "For a WASI command with `Main`, try `lin run . --target wasm32-wasi`. File access depends on host permissions. `wasm32-none` and `js-none` lack native file and thread facilities. Select implementations with flags such as `BuildTarget.HAS_THREADS`."),
    related("when-target", "11-3")),

  topic("firmware", "裸机与 UEFI", "Bare metal and UEFI",
    p("先用最小入口验证编译和链接。`--bare` 省去 GC、调度器和普通宿主服务，入口不能依赖 `Println`。下面只生成供检查的镜像，没有初始化外设。",
      "Check compilation and linking with a minimal entry point. `--bare` omits the GC, scheduler and ordinary host services. The entry point cannot rely on `Println`. This example only produces images for inspection and does not initialize peripherals."),
    example("lin", "firmware.lin", `@NoGc
pub fun Main() -> I64 { 0 }`),
    example("bash", "CLI", `lin build firmware.lin --target thumbv7em-none --bare -o fw.elf
lin build firmware.lin --target x86_64-uefi --bare -o boot.efi`),
    p("固件项目通常还要配置目标内存与启动逻辑。`@Export(\"_start\")` 可接管启动，UEFI 可提供 `efi_main`。`@Section`、`@Align` 和 `@Used` 用于段放置与保留，`@Interrupt` 描述中断处理函数。烧录之前核对板级内存布局、向量表、栈和镜像格式。",
      "Firmware also needs a memory layout and startup code for its device. `@Export(\"_start\")` can take over startup. UEFI can provide `efi_main`. Use `@Section`, `@Align` and `@Used` for placement and retention, and `@Interrupt` for handlers. Check memory layout, the vector table, stack and image format against the board before flashing."),
    p("对于 Cortex-M 等需要指定存储区的目标，可在清单中写入 `[memory]`。以下演示 512 KiB Flash 和 128 KiB RAM，起始地址与容量都以字节表示。数值只用于演示，实际配置须与设备一致。",
      "For targets with an explicit memory map such as Cortex-M, set `[memory]` in the manifest. This example uses 512 KiB of flash and 128 KiB of RAM. Origins and lengths are in bytes. Replace these illustrative values with those for your device."),
    example("toml", "lin.toml", `[memory]
flash_origin = 0x08000000
flash_size = 0x00080000
ram_origin = 0x20000000
ram_size = 0x00020000`),
    related("nogc", "12-1")),

  topic("optimize", "选择优化、CPU 与报告", "Optimization, CPU profiles and reports",
    table([["选项", "Option"], ["用途", "When to use it"]],
      ["`--opt default|speed|size|none`", ["先用默认值，对同一工作负载比较速度与大小。调试时可关闭优化。", "Start with defaults. Compare speed and size on the same workload. Disable optimization for debugging."]],
      ["`--cpu baseline`", ["优先兼容。选择 `x86-64-v2`、`x86-64-v3`、`armv8.1-a` 或 `armv8.2-a-crypto` 前核对部署设备。", "Favor compatibility. Check deployment hardware before choosing `x86-64-v2`, `x86-64-v3`, `armv8.1-a` or `armv8.2-a-crypto`."]],
      ["`--size-report`", ["检查函数代码大小与栈深度报告。", "Inspect function sizes and stack depth."]],
      ["`--inline-report`", ["查明内联成功和被跳过的调用点。", "Inspect successful and missed inlining decisions."]],
      ["`--soft-float`", ["在支持的裸机目标上使用软件浮点。", "Choose software floating point on supported bare targets."]]),
    example("bash", "CLI", `lin build . --opt size --size-report
lin build . --opt speed --inline-report`)),

  topic("cache", "增量缓存与排错", "Incremental builds and troubleshooting",
    p("重复构建时，工具链可以复用产物和模块级 `.lmod`、`.lmir` 缓存。目标、构建参数和依赖都可能影响缓存。排查时固定这些输入，先做一次 `--no-cache` 对照构建，测试结果缓存也可单独跳过。",
      "Repeated builds can reuse artifacts and module-level `.lmod` and `.lmir` caches. Targets, build parameters and dependencies affect reuse. Hold these inputs steady and compare a `--no-cache` build. Test result caching can be bypassed separately."),
    example("bash", "CLI", `lin build --no-cache
lin test --no-cache`),
    p('自定义全局缓存位置使用 `LIN_CACHE_DIR`。需要清理时先了解 <a href="#commands/clean">`lin clean` 各选项的范围</a>。把 `lin.lock` 保留在版本库，缓存目录可以重新生成。',
      'Set `LIN_CACHE_DIR` for a custom global cache location. Check <a href="#commands/clean">the scope of each `lin clean` option</a> before cleaning. Commit `lin.lock`. Cache entries can be regenerated.'))
);

export const patchLimits = topic("patch-limits", "识别需要重新构建的变更", "Know when to rebuild",
  p("选择需要更新的范围。`@HotUpdate` 标记单个函数或方法，`@file:HotUpdate` 标记文件，`[package]` 下的 `hot_update = true` 选中整包。构建时传入 `--hot-update` 启用支持。",
    "Choose which code can change. Use `@HotUpdate` for a function or method, `@file:HotUpdate` for a file or `hot_update = true` in `[package]` for the whole package. Build with `--hot-update` to enable patch support."),
  p("先保存与已部署二进制完全配套的 `.linmeta`。只修改函数体，再对同一基线生成补丁。若修改了基线结构体布局、热更新函数签名或全局变量的类型和大小，可能收到 `BE010`。这类变化需要构建和部署新的基线。",
    "Keep the `.linmeta` matching the deployed binary. Change a function body and generate the patch against that baseline. Changing a baseline layout, a hot function signature or a global variable’s type or size can trigger `BE010`. Build and deploy a new baseline for those changes."),
  p("加载前检查目标、版本和补丁来源。`LoadPatchFile` 返回 `Report ! HotError`，失败时记录原因，成功时再用 `OnReload` 刷新派生状态。`RevertAll()` 切回原来的函数实现，已经修改的状态和外部 I/O 需要应用自己处理。",
    "Check the target, version and patch origin before loading. `LoadPatchFile` returns `Report ! HotError`. Record failures and refresh derived state on success via `OnReload`. `RevertAll()` restores function implementations. Your application remains responsible for prior state changes and external I/O."));
