import { chapter, example, p, related, table, topic } from "./topic.js";

const modules = names => names.split(" ").map(name =>
  '<a href="../docs/' + name + '.html"><code>' + name + '</code></a>').join(" · ");

export const libraries = chapter("libraries", "标准库与常用任务", "Everyday libraries",
  "从一个具体任务出发选择模块。先认清数据的形态，再决定在哪里处理错误、释放资源，以及代码需要什么运行环境。",
  "Choose modules by task. Start with the shape of the data, then decide where to handle failures, release resources and cross into the host system.",

  topic("layers", "core、std 与 Grove", "core, std and Grove",
    p("`core` 提供基础类型、内存和硬件操作。`std` 在其上提供集合、I/O、运行时和工具支持。普通程序会自动获得 prelude 中的常用名称，例如 `String`、`List` 和 `Println`。其他模块用 `import` 引入。",
      "`core` provides fundamental types, memory operations and hardware primitives. `std` adds collections, I/O, runtime services and tools. Ordinary programs get prelude names such as `String`, `List` and `Println` automatically. Use `import` for other modules."),
    p('<a href="https://lin-community.github.io/grove/">Grove</a> 是独立发布的社区扩展库。需要日历日期、配置、日志或路由时，可以在项目根目录添加一次依赖，提交生成的清单和锁文件。下面的例子先取 UTC 时间，再计算七天后的日期。',
      '<a href="https://lin-community.github.io/grove/">Grove</a> is an independently released community library for calendar dates, configuration, logging and routing. Add the dependency once from the project root and commit the manifest and lockfile. This example takes the current UTC time and computes a date seven days later.'),
    example("bash", "CLI", "lin add lin-community/grove"),
    example("lin", "src/main.lin", `import grove.datetime as dt

pub fun Main() -> I64 {
    let next = dt.DateTime.NowUtc().AddDays(7)
    Println(next.FormatDate())
    0
}`),
    p('使用 `lin run` 运行。要从本地路径或指定源解析依赖，参见<a href="#cli-packages/manifest-deps">依赖清单</a>和<a href="#projects/sources">包来源</a>。',
      'Run with `lin run`. See <a href="#cli-packages/manifest-deps">the manifest</a> and <a href="#projects/sources">package sources</a> for local paths and registries.'),
    related("imports", "3-2")),

  topic("text", "清理输入与构造文本", "Normalize input and build text",
    p("`import std.strings` 会引入字符串扩展方法。先用 `Split` 切字段，再对每一项调用 `Trim`，避免只去掉整行两端的空格。频繁追加文本可用 `StringBuilder`，最后调用一次 `Build()`。",
      "`import std.strings` brings string extensions into scope. Split the line, then trim each field individually. For repeated appends, use a `StringBuilder` and call `Build()` once at the end."),
    example("lin", "tags.lin", `import std.strings

pub fun Main() -> I64 {
    let tags: List[String] = []
    for part in " web, cli, , tools ".Split(",") {
        let tag = part.Trim()
        if tag.Len() > 0 { tags.Push(tag) }
    }
    Println(String.Join(tags.AsSlice(), " / "))
    0
}`),
    p("输出 `web / cli / tools`。这个分隔符算法适合简单标签，带引号和转义符的表格需要能识别语法的解析器。",
      "The result is `web / cli / tools`. Delimiter splitting works for tags. Tabular data with quoting and escapes needs a parser that understands those rules."),
    related("maybe-try", "2-7")),

  topic("encoding", "字节、十六进制与 Base64", "Bytes, hex and Base64",
    p("文本是 UTF-8 字节的一种解释。原始网络数据先保留为 `Slice[U8]` 或 `List[U8]`，要展示时再编码。`HexEncode` 和 `Base64Encode` 返回字符串。反方向要处理非法字符或长度错误。",
      "Text is one interpretation of a byte sequence. Keep raw network data in a `Slice[U8]` or `List[U8]` and encode it for display. `HexEncode` and `Base64Encode` return strings. Decoders can fail on invalid characters or lengths."),
    example("lin", "bytes.lin", `import std.encoding

pub fun Main() -> I64 {
    let data = b"Lin"
    Println(encoding.HexEncode(data))
    Println(encoding.Base64Encode(data))
    match encoding.HexDecode("4c696e") {
        .Ok(bytes) => Println("\${bytes.Len()} bytes")
        .Err(_) => return 1
    }
    0
}`),
    p("把输入改为 `\"4c6\"`，观察错误分支。URL 安全的 Base64 变体使用 `Base64UrlEncode` / `Base64UrlDecode`。表单字段的空格转义使用 `FormUrlEncode`。",
      "Try `\"4c6\"` to visit the error branch. Pair `Base64UrlEncode` with `Base64UrlDecode` for the URL-safe alphabet. Use `FormUrlEncode` for form fields with spaces."),
    related("utf8-bytes", "2-7")),

  topic("json", "动态 JSON 与类型化解码", "Dynamic and typed JSON",
    p("字段来自用户时，`json.Parse` 先得到 `Value ! JsonError`，再用 `Get` 查找键。缺键返回 `.None`，显式的 JSON null 是一个值，可以用 `IsNull()` 辨认。",
      "When users supply the keys, `json.Parse` returns `Value ! JsonError`. Use `Get` to look up a key. A missing key gives `.None` while an explicit JSON null is a value you can test with `IsNull()`."),
    example("lin", "lookup.lin", `import std.json

pub fun Main() -> I64 {
    let obj = match json.Parse(#"{"tag":null}"#) {
        .Ok(v) => v
        .Err(_) => return 1
    }
    for key in ["tag", "title"] {
        match obj.Get(key) {
            .Some(v) => Println(key + " = " + v.Stringify())
            .None => Println(key + " is missing")
        }
    }
    0
}`),
    p("结构固定时给类型加 `@serde.Serializable`，编译器为它生成序列化和反序列化实现。`json.Decode[T]` 直接产生类型化的值，`json.Encode` 将其写回。调用者仍须处理解析失败和字段类型不匹配。",
      "For a known schema, `@serde.Serializable` generates serialization and deserialization implementations. `json.Decode[T]` builds a typed value directly and `json.Encode` writes it back. Handle both malformed input and field type mismatches."),
    example("lin", "task.lin", `import std.json
import std.serde

@serde.Serializable
struct TaskInfo {
    @serde.Field(rename: "task_id")
    pub id: I64
    @serde.Field(skipIfNone: true)
    pub note: ?String
}

pub fun Main() -> I64 {
    let task = match json.Decode[TaskInfo](#"{"task_id":7}"#) {
        .Ok(item) => item
        .Err(err) => { Println(err.ToString()); return 1 }
    }
    Println("\${task.id}: \${task.note ?? "no note"}")
    0
}`),
    p("`rename` 改变外部键名，`skipIfNone` 在编码时省略空选项，`skip` 可排除内部字段。需要逐个令牌处理数据时可查阅 `std.json` 的 `Reader` 和 `Writer`。",
      "`rename` sets the external key. `skipIfNone` omits absent options on output. `skip` can exclude internal fields. See `Reader` and `Writer` in `std.json` for token-level processing."),
    p("类型化示例使用编译期生成的实现。浏览器语言服务可能暂时看不到这些方法，出现 `SEM061` 时先用「运行」或本地 `lin check` 确认。如果编译也失败，再核对注解、导入和字段类型。",
      "The typed example uses generated implementations. The browser language server can miss these methods. Confirm a reported `SEM061` with Run or `lin check`. If compilation also fails, check the attributes, imports and field types."),
    related("std-serde", "11-2")),

  topic("files", "路径、文件与流", "Paths, files and streams",
    p("`std.path` 可以拼接路径而不访问磁盘。相对路径从进程当前工作目录解析。从项目根目录运行下面的代码，读取清单。把路径改成不存在的文件，检查退出状态。",
      "`std.path` can build a path without accessing the disk. Relative paths resolve from the process working directory. Run this at the project root to read the manifest, then try a missing file and check the exit status."),
    example("lin", "src/main.lin", `import std.fs

pub fun Main() -> I64 {
    match fs.ReadText("lin.toml") {
        .Ok(text) => Println("manifest: \${text.Len()} bytes")
        .Err(err) => {
            Println(err.ToString())
            return 1
        }
    }
    0
}`),
    p("`fs.ReadText` 适合小文件。大文件用 `fs.File.Open` 获取句柄，立刻安排 `defer` 关闭，再分块读取。每次 `Read` 把新字节追加到列表，返回 0 表示到达文件末尾。这里每轮创建独立的缓冲区。",
      "Use `fs.ReadText` for small files. For larger ones, open a handle, defer closing it immediately and read in chunks. `Read` appends bytes to the list and returns zero at end of file. This loop uses a fresh buffer per iteration."),
    example("lin", "count.lin", `import std.fs
import std.io

fun Count[R](var reader: R) -> I64 ! io.IoError where R: io.Reader {
    var total = 0
    for {
        let buf: List[U8] = []
        let n = try reader.Read(buf, 4096)
        if n == 0 { break }
        total += n
    }
    .Ok(total)
}

pub fun Main() -> I64 {
    var file = match fs.File.Open("lin.toml") {
        .Ok(f) => f
        .Err(_) => return 1
    }
    defer { file.Close() }
    match Count(var file) {
        .Ok(n) => Println("\${n} bytes")
        .Err(e) => { Println(e.ToString()); return 1 }
    }
    0
}`),
    p("这里对 `io.Reader` 编程，因此 `Count` 也可接收实现相同接口的其他流。写入时考虑短写，`io.WriteAll(var writer, data)` 会循环写完或返回错误。",
      "The bound on `Count` also accepts other streams implementing `io.Reader`. Account for short writes on output. `io.WriteAll(var writer, data)` keeps writing until it finishes or fails."),
    related(null, "8-5")),

  topic("process", "命令行参数、环境与子进程", "Arguments, environment and processes",
    p("`os.Args()` 返回参数列表。`os.LookupEnv` 可区分空值和未设置的变量。启动子进程时用 `Command` 逐个传入参数，参数中的空格会保留。下面的例子要求 `lin` 在 PATH 中。",
      "`os.Args()` returns the argument list. `os.LookupEnv` distinguishes an empty variable from a missing one. Pass individual arguments to `Command` to preserve spaces. This example expects `lin` on PATH."),
    example("lin", "version.lin", `import std.os
import std.process

pub fun Main() -> I64 {
    Println("args: \${os.Args().Len()}")
    var cmd = process.Command.New("lin")
    cmd.Arg("version")
    match cmd.Output() {
        .Ok(out) => {
            if !out.IsSuccess() {
                Println(out.stderr)
                return out.status
            }
            Println(out.stdout)
        }
        .Err(err) => { Println(err.ToString()); return 1 }
    }
    0
}`),
    p("`.Err` 表示调用过程失败。`.Ok` 仍有非零退出码的可能，先判断 `IsSuccess()`，再分别处理标准输出和错误输出。",
      "`.Err` signals failure of the operation itself. An `.Ok` result can still carry a nonzero exit status. Check `IsSuccess()` before using standard output and standard error.")),

  topic("time", "时间与可复现的随机序列", "Time and reproducible random sequences",
    p("时间戳用 `time.SystemTime.Now()`，比较耗时用 `time.Instant.Now()` 和 `Elapsed()`。用 `time.Duration.FromMillis(250)` 明示单位。把随机种子作为输入，就能重放一次模拟。",
      "Use `time.SystemTime.Now()` for a timestamp and `time.Instant.Now()` with `Elapsed()` for elapsed time. Express units explicitly with `time.Duration.FromMillis(250)`. Pass a seed to replay a simulation."),
    example("lin", "dice.lin", `import std.rand

pub fun Main() -> I64 {
    var dice = rand.Rng.FromSeed(42u64)
    for _ in 0..4 {
        Println("\${dice.NextRange(1, 7)}")
    }
    0
}`),
    p("`NextRange(1, 7)` 的上界不包含在结果中。固定种子适合测试，重复运行会得到同一串点数。",
      "The upper bound of `NextRange(1, 7)` is exclusive. A fixed seed makes repeated runs of the test produce the same rolls."),
    related(null, "8-4")),

  topic("index", "按任务查 API", "Find an API by task",
    p("以下链接进入与当前教程同源的 API 文档，可以继续查看签名和源码。部署目标可能只提供其中一部分，例如浏览器中的示例无法直接操作本地文件。",
      "These links open API signatures and sources from the same source tree as the guide. Target support varies. Browser examples cannot directly access local files, for instance."),
    table([["任务", "Task"], ["模块", "Modules"]],
      [["类型与集合", "Types and collections"], modules("core.prelude std.prelude")],
      [["文本与格式", "Text and formatting"], modules("std.strings std.bytes core.fmt core.buf")],
      [["结构化数据", "Structured data"], modules("std.encoding std.json std.serde")],
      [["计算与排序", "Computation and sorting"], modules("core.math core.bits core.sort core.simd std.rand")],
      [["文件与系统", "Files and system"], modules("std.fs std.path std.io std.os std.process std.time")],
      [["网络与协议", "Network protocols"], modules("std.net std.http std.tls")],
      [["散列与密码库", "Hashing and cryptography"], modules("std.hash std.crypto")],
      [["并发与运行时", "Concurrency and runtime"], modules("std.sync core.sync core.atomic std.runtime std.hot")],
      [["内存与外部调用", "Memory and interop"], modules("core.mem core.alloc core.ffi std.ffi")],
      [["旧分配接口（已弃用）", "Legacy allocators (deprecated)"], modules("std.alloc")],
      [["硬件", "Hardware"], modules("core.arch core.cpu core.hint core.mmio")],
      [["测试与编译工具", "Testing and build tools"], modules("std.testing std.gen core.audit core.embed")]
    ))
);

export const tasks = topic("tasks", "任务的结果与失败", "Task results and failures",
  p("`spawn` 产生 `Task[T]`。先启动两个任务，再收集它们的结果。若每次启动后都立即 `Join()`，后一个任务要等前一个结束才能开始。",
    "`spawn` produces a `Task[T]`. Launch both tasks before collecting either result. Joining immediately after each spawn would delay the second task until the first finishes."),
  example("lin", "tasks.lin", `fun Double(n: I64) -> I64 { n * 2 }

pub fun Main() -> I64 {
    let a = spawn Double(10)
    let b = spawn Double(11)
    Println("sum: \${a.Join() + b.Join()}")
    0
}`),
  p("任务中未捕获的 `panic` 会在 `Join()` 处重新抛出。若希望调用方显式处理，写成 `spawn recover { Double(10) }`，此时 `Join()` 得到 `I64 ! String`。在不支持线程的目标上，先用 `@When(BuildTarget.HAS_THREADS)` 隔离并发实现。",
    "An uncaught task panic is raised again at `Join()`. For explicit handling, use `spawn recover { Double(10) }`. Its `Join()` yields `I64 ! String`. Gate concurrent implementations with `@When(BuildTarget.HAS_THREADS)` for targets without thread support."),
  related("when-target", "9-1"));

export const coordination = topic("coordination", "结束信号与共享状态", "Shutdown and shared state",
  p("由生产者在最后一次发送后关闭通道。消费者一直读取到 `.None`，最后再等待生产者。即使缓冲区比任务数小，也能持续腾出空间。把下面的容量改为 1 试试。",
    "Have the producer close the channel after its last send. Drain it until `.None` before joining. This makes room for more data even if the buffer holds fewer items than the producer sends. Try a capacity of one."),
  example("lin", "drain.lin", `pub fun Main() -> I64 {
    var jobs = Channel[I64].New(2)
    let producer = spawn {
        defer { jobs.Close() }
        for n in 1..=5 {
            _ = jobs <- n
        }
        0
    }
    var sum = 0
    for {
        match <-jobs {
            .Some(n) => { sum += n }
            .None => break
        }
    }
    Println("sum: \${sum}")
    producer.Join()
}`),
  table([["需要", "Need"], ["选择与约束", "Primitive and constraints"]],
    [["区分收发两端", "Separate the endpoints"], ["`Split()` 将能力分给 `Sender[T]` 和 `Receiver[T]`。", "`Split()` gives `Sender[T]` and `Receiver[T]` separate capabilities."]],
    [["同步一组任务", "Wait for a group"], ["`std.sync.WaitGroup` 在启动前 `Add`，每个任务用 `defer` 调 `Done`，调用方 `Wait`。", "Call `Add` on `std.sync.WaitGroup` before starting work, defer `Done` in each task and `Wait` in the caller."]],
    [["修改复合状态", "Update shared state"], ["`Mutex[T].With` 把一次读改写放进同一临界区。避免持锁等待另一个任务。", "Use `Mutex[T].With` for a read-modify-write in one critical section. Avoid waiting for a task while holding the lock."]],
    [["初始化一次", "Initialize once"], ["需要时才构造值可用 `std.sync.Lazy[T]`。", "Use `std.sync.Lazy[T]` for on-demand construction."]]),
  related(null, "9-2"));

export const globals = topic("globals", "模块状态与线程局部存储", "Module state and thread-local storage",
  p("模块顶层的 `let` 需要可以安全共享的类型。用 `Mutex[I64]` 存储计数值，把读取、加一、写回放在同一次 `With` 调用里。保存为 `hits.lin`，在支持线程的本地目标上运行 `lin run hits.lin`，输出是 `hits = 2`。",
    "A module-level `let` needs a type that can be shared safely. Store a counter in `Mutex[I64]` and keep the read, increment and write inside a single `With` call. Save this as `hits.lin` and run `lin run hits.lin` on a threaded target to see `hits = 2`."),
  example("lin", "hits.lin", `let HITS: Mutex[I64] = Mutex[I64].New(0)

fun Record() {
    HITS.With((n) => { *n += 1 })
}

pub fun Main() -> I64 {
    let task = spawn { Record() }
    Record()
    task.Join()
    Println("hits = \${HITS.Get()}")
    0
}`),
  p("单独加锁的 `Get` 和 `Set` 之间仍可能有其他任务写入。对单个整数也可以选用 `core.atomic` 的原子操作。普通的顶层可变状态必须显式声明为 `unsafe var`，每次读写都要处于 `unsafe` 上下文，同步由调用方负责。",
    "Another task can write between separately locked `Get` and `Set` calls. Atomic operations in `core.atomic` are another choice for a single integer. Plain mutable globals require `unsafe var`. Every access needs an `unsafe` context and the caller must arrange synchronization."),
  p("`@ThreadLocal` 用于顶层 `unsafe var`，按操作系统线程保存独立值。协程可能在不同工作线程上执行。需要随任务传递的数据应该作为参数传入。",
    "Apply `@ThreadLocal` to a module-level `unsafe var` for one value per OS thread. A task may run on different worker threads. Pass task-specific data as arguments."),
  related(null, "9-2"));

export const http = topic("http", "HTTP 请求与响应", "HTTP requests and responses",
  p("调用 `http.Get` 成功表示收到了 HTTP 响应。服务端仍可能返回 404 或 500。这个命令行工具从参数读取 URL，分别处理传输失败和 HTTP 状态。",
    "A successful `http.Get` means the client received an HTTP response. The server can still return 404 or 500. This CLI reads a URL from its arguments and handles transport failures and HTTP status separately."),
  example("lin", "fetch.lin", `import std.http
import std.os

pub fun Main() -> I64 {
    let args = os.Args()
    if args.Len() != 2 { return 2 }
    match http.Get(args[1]) {
        .Ok(reply) => {
            Println("status: \${reply.status}")
            if reply.status < 200 || reply.status >= 300 { return 1 }
            Println(reply.body)
        }
        .Err(e) => { Println(e.ToString()); return 1 }
    }
    0
}`),
  p("多次访问同一主机时可复用 `http.Client`，通过 `ClientConfig` 设置连接和读写超时、响应体大小上限及 TLS 配置。大响应可用 `http.OpenStream` 逐块读取，SSE 事件流用 `http.OpenSse`，记得关闭流。",
    "Reuse an `http.Client` for repeated calls to one host. `ClientConfig` controls connection and I/O timeouts, body limits and TLS configuration. For large responses use `http.OpenStream`, or `http.OpenSse` for a stream of events. Close the stream when finished."));
