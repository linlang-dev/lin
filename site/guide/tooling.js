import { chapter, example, p, related, table, topic } from "./topic.js";

export const tooling = chapter("tooling", "检查、审计与生成", "Checks, audits and generation",
  "从一次局部检查开始，读懂诊断，审阅修复，再把可重复的检查交给持续集成。",
  "Check a small change, understand the diagnostic, review a fix and take repeatable checks into continuous integration.",

  topic("diagnostics", "读懂第一条诊断", "Read the first diagnostic",
    p("终端诊断包含路径、行列、严重程度、编号和标注范围。先看第一处位置，修复后重新检查。上游类型缺失可能使后续多处调用都报错。",
      "Terminal diagnostics give a file, line and column, severity, code and highlighted span. Fix the first location and recheck. One missing type can cause failures at many later calls."),
    example("bash", "CLI", `lin check --include-tests
lin check --format json
lin check --deny-warnings
lin check --error-format json`),
    p("`lin check --format json` 输出整份报告，包括 `ok`、诊断计数和 `diagnostics` 数组。全局选项 `--error-format json` 让编译器逐行输出诊断对象（NDJSON），适合边读边处理。两种方式都要检查进程退出码。",
      "`lin check --format json` emits one report including `ok`, counts and the `diagnostics` array. The global `--error-format json` option streams individual diagnostic objects, one per line (NDJSON). Check the process exit code in both cases."),
    table([["前缀", "Prefix"], ["查找方向", "Where to look"]],
      ["`LEX` · `SYN`", ["字面量、分隔符、换行和括号配对。", "Literals, separators, line breaks and matching delimiters."]],
      ["`SEM` · `WARN`", ["名称、可见性、类型推导、模式覆盖和未使用的值。", "Names, visibility, type inference, pattern coverage and unused values."]],
      ["`PKG`", ["清单、依赖别名、目标选择和锁文件。", "Manifests, aliases, selected targets and lockfiles."]],
      ["`LINT` · `AUD` · `SPEC`", ["分别查看静态检查、能力审计或规约验证的输出。", "Read the lint, audit or specification verification report respectively."]]),
    p('例子中若 `match` 缺少一个变体，先读 `SEM076` 列出的未覆盖模式。增加具体分支能让未来的新变体再次触发提醒。完整分类见<a href="../spec/index.html?v=dev#sec-appendix-b">诊断附录</a>。',
      'For an incomplete `match`, read the uncovered patterns reported by `SEM076`. Adding explicit arms keeps future variants visible to the checker. See the <a href="../spec/index.html?v=dev#sec-appendix-b">diagnostic index</a>.'),
    related("enums", "8-3")),

  topic("lint", "格式、缺陷检查与自动修复", "Formatting, linting and fixes",
    p("`lin fmt --check` 检查格式，`lin lint` 在类型信息之上检查可疑写法。用 `--category` 选择类别，`--only` 选择具体编号。生成 SARIF 报告时可把标准输出保存为文件。",
      "`lin fmt --check` checks formatting. `lin lint` uses type information to find suspicious code. Select a category with `--category` or codes with `--only`. Save standard output to a file to keep a SARIF report."),
    example("bash", "CLI", `lin fmt --check .
lin lint --category correctness --include-tests
lin lint --format sarif > lint.sarif
lin fix --diff
lin fix --only WARN002,WARN003 --diff`),
    p("先读差异。确认后去掉 `--diff` 才会应用修复并按需格式化。`--check` 可检查是否还有可修项。`--unsafe` 会扩大修复范围，例如移除未使用的变量可能影响初始化时的副作用。写入后检查版本库差异并重新运行测试。",
      "Review the diff. Omit `--diff` to apply fixes and format affected files. Use `--check` to detect remaining fixes. `--unsafe` expands the scope. For instance, removing an unused binding may affect initializer side effects. Inspect the working tree and rerun tests after writing.")),

  topic("audit", "审计能力边界", "Audit capability boundaries",
    p("`lin audit` 可单独运行，无需创建 `.lins`。将约束写在关心的函数上，审计器沿调用图报告违规路径。下面把打印留在入口函数，只约束计算部分。",
      "`lin audit` runs independently of `.lins`. Annotate the functions you care about and inspect the reported call paths. This program keeps printing in the entry point and applies the constraints to the calculation."),
    example("lin", "quota.lin", `import core.audit

@audit.NoAlloc
@audit.NoBlocking
@audit.NoUnsafe(transitive: true)
fun Remaining(total: I64, used: I64) -> I64 {
    if used >= total { return 0 }
    total - used
}

pub fun Main() -> I64 {
    Println("remaining: \${Remaining(10, 3)}")
    0
}`),
    example("bash", "CLI", `lin audit quota.lin
lin audit --include-tests --fail-on warning --format json`),
    p("`@audit.NoAlloc` 包括托管和非托管堆分配。`@audit.NoBlocking` 约束阻塞操作。`NoUnsafe` 默认检查当前函数，`transitive: true` 还检查 core 和 std 以外的被调函数。`@audit.Trust` 是需要审查理由的显式信任边界。`@NoGc` 则由语言的类型和调用规则直接约束。",
      "`@audit.NoAlloc` covers managed and unmanaged heap allocation. `@audit.NoBlocking` constrains blocking operations. `NoUnsafe` checks the function itself by default. `transitive: true` includes callees outside core and std. Review the stated reason for every explicit `@audit.Trust` boundary. The language separately enforces `@NoGc` in types and calls."),
    example("toml", "lin.toml", `[audit]
check_no_alloc = true
check_no_blocking = true
check_no_unsafe = true
deny_unsafe_deps = ["my_parser"]
allow_extern = ["sqlite3_*", "memcpy"]
fail_on = "error"`),
    p("前三项分别开启对应的注解检查。`deny_unsafe_deps` 按包名限制不安全代码和外部声明。`allow_extern` 非空时，第三方外部符号必须匹配其中的模式。请换成项目实际使用的包名和符号。违反包策略报 `AUD004`。`fail_on` 可设为 `error`、`warning` 或 `none`，控制命令何时以失败状态退出。",
      "The first three switches enable checks for the corresponding annotations. `deny_unsafe_deps` restricts unsafe code and extern declarations by package name. When `allow_extern` is nonempty, third-party external symbols must match a listed pattern. Substitute your package names and symbols. Policy violations produce `AUD004`. Choose `error`, `warning` or `none` for `fail_on` to control the exit status."),
    related("audit-contracts", "11-6")),

  topic("compatibility", "语义快照与 API 兼容性", "Semantic snapshots and compatibility",
    p("在修改库之前，把 `lin inspect` 的只读语义快照保存为基线。修改后运行 `lin semver-check`。如果已经有可用的 Git 版本，也可通过 `--rev` 对比。",
      "Before changing a library, save a read-only semantic snapshot from `lin inspect`. Run `lin semver-check` after editing. With an existing Git revision, `--rev` provides another baseline."),
    example("bash", "CLI", `lin inspect --format json > baseline.json
lin semver-check --baseline baseline.json
lin semver-check --rev HEAD --format json`),
    p("独立比较相同目标、依赖与功能集合下的公开接口，重点审查删除、改名及签名变化。生成的快照格式仍属实验性。调用约定之外的行为变化需要测试或规约覆盖。",
      "Compare the public surface under matching targets, dependencies and features. Review removals, renames and signature changes. The snapshot format is experimental. Tests or specifications are needed to catch changes in behavior."),
    table([["报告中的符号", "Symbols"], ["可能破坏兼容性的变化", "Breaking changes"]],
      [["结构体", "Structs"],
        ["`SV001` 删除或收窄可见性，`SV002` 泛型参数数量变化。字段被移除或隐藏（`SV003`）、改类型（`SV004`）、改为只读（`SV005`），或新增必填字段（`SV006`）。",
          "`SV001` removal or reduced visibility, `SV002` changed generic arity. Fields can be removed or hidden (`SV003`), retyped (`SV004`), made read-only (`SV005`) or added without a default (`SV006`)."]],
      [["枚举", "Enums"],
        ["`SV007` 删除或收窄可见性，`SV008` 泛型参数数量或底层类型变化。删除变体（`SV009`）、新增变体（`SV010`）或修改载荷（`SV011`）都可能影响匹配。",
          "`SV007` removal or reduced visibility, `SV008` changed generic arity or base type. Removing (`SV009`) or adding (`SV010`) a variant, or changing its payload (`SV011`), can break a match."]],
      [["函数与方法", "Functions and methods"],
        ["`SV012` 删除或收窄可见性，`SV013` 泛型参数数量变化，`SV014` 参数变化，`SV015` 返回类型变化，`SV016` 新增 `unsafe`，`SV017` 收紧 `where` 约束。",
          "`SV012` removal or reduced visibility, `SV013` changed generic arity, `SV014` changed parameters, `SV015` new return type, `SV016` now `unsafe`, `SV017` tighter `where` bound."]],
      ["`trait`",
        ["`SV018` 删除、隐藏或改变泛型参数数量或父约束，`SV019` 方法移除或签名变化，`SV020` 新方法没有默认实现，`SV021` 移除已有实现。",
          "`SV018` removal, reduced visibility, changed generic arity or supertraits. `SV019` removed or changed method, `SV020` new required method, `SV021` removed implementation."]],
      [["别名与值", "Aliases and values"],
        ["`SV022` 类型别名移除、隐藏、泛型参数数量或目标变化。`SV023` 常量或全局变量移除、隐藏、类型变化，或可写全局变量改为只读。",
          "`SV022` removed or hidden alias, changed generic arity or target. `SV023` removed, hidden or retyped constant or global, or a global made read-only."]]),
    p("兼容的新增项单独报告。`SV101` 包括新结构体或带默认值的新字段，`SV102` 表示新枚举，`SV103` 表示新函数，`SV104` 包括新 trait 或带默认实现的新方法，`SV105` 表示新增实现，`SV106` 包括新别名、常量或全局变量。",
      "Compatible additions have their own codes. `SV101` covers a new struct or defaulted field, `SV102` an enum, `SV103` a function, `SV104` a trait or defaulted method, `SV105` a trait implementation and `SV106` an alias, constant or global.")),

  topic("docs", "编写可执行的 API 文档", "Write executable API docs",
    p("`//!` 放在文件开头，`///` 紧贴要说明的声明。先写一句用途，再给可运行的 Lin 示例。在名为 `pricing` 的库中保存下例，然后用文档测试防止示例失效。",
      "Use `//!` at the start of a file and put `///` immediately before a declaration. Start with its purpose and add a runnable Lin example. Save this in a library named `pricing` and run doc tests to catch drift."),
    example("lin", "src/lib.lin", `/// Returns the price of a fixed-size pair.
/// \`\`\`lin
/// if pricing.Pair(3) != 6 { panic "unexpected total" }
/// \`\`\`
pub fun Pair(unit: I64) -> I64 { unit * 2 }`),
    example("bash", "CLI", `lin test --doc
lin doc src --format html -o api
lin doc src --format md -o reference
lin doc src --format llms -o llms.txt`),
    p("代码围栏的 `lin,no_run` 只编译，`lin,compile_fail` 期望编译失败，`lin,ignore` 跳过。HTML 适合浏览和源码导航，Markdown 适合合入项目文档，`llms` 适合向助手提供当前接口。",
      "Fence modifiers include `lin,no_run` to compile only, `lin,compile_fail` to expect a compile failure and `lin,ignore` to skip. HTML supports browsing and source navigation, Markdown fits project docs, and `llms` supplies current API context to an assistant."),
    related(null, "2-2")),

  topic("generation", "查看生成代码与自定义生成器", "Inspect and extend code generation",
    p('先给结构体加 <a href="#libraries/json">`@serde.Serializable`</a>，运行 `lin gen src` 查看生成结果。用 `-o` 时选一个位于手写源码目录之外的文件，避免重复定义。自定义生成器在 `lin.toml` 中按项注册。',
      'After adding <a href="#libraries/json">`@serde.Serializable`</a>, run `lin gen src` to inspect generated code. With `-o`, choose an output outside the handwritten source directory to avoid duplicate declarations. Register custom generators in `lin.toml`.'),
    example("toml", "lin.toml", `[[generators]]
name = "api-bindgen"
phase = "pre"
entry = "tools/bindgen"
inputs = ["api_spec.json"]
output = ".lin/gen/api"`),
    p("这个 `pre` 配置假设项目提供了 `tools/bindgen` 和输入文件。生成器在收集源码前读取 `inputs`，产生的模块可供程序导入。依赖声明与注解的工具用 `sem` 阶段。构建会执行项目提供的生成器，在陌生仓库里应先检查这些入口。",
      "This `pre` configuration assumes the project supplies `tools/bindgen` and an input file. The generator reads `inputs` before source discovery and emits a module that the program can import. Use the `sem` phase to work with declarations and attributes. Builds execute generator programs, so inspect their entry points in unfamiliar repositories."),
    related(null, "11-5")),

  topic("route-count", "实作：从注解生成常量", "Generate a constant from attributes",
    p('在新的 `routes` 目录下创建以下清单。把<a href="#compile-time/custom">自定义注解</a>的 `routes.lin` 示例保存为 `src/main.lin`，保留 `Route` 和两个带注解的函数。将 `Main` 里的打印语句换成 `Println("routes = ${ROUTE_COUNT}")`。这个常量将由生成器提供。',
      'Create this manifest in a new `routes` directory. Save the <a href="#compile-time/custom">custom attribute example</a> as `src/main.lin`. Keep `Route` and the two annotated functions. Replace the print statement in `Main` with `Println("routes = ${ROUTE_COUNT}")`. The generator will supply this constant.'),
    example("toml", "lin.toml", `[package]
name = "routes"
version = "0.1.0"

[[generators]]
name = "route-count"
phase = "sem"
entry = "tools/count"`),
    p("在包根目录下建立 `tools/count/main.lin`。`gen.ReadInput` 获取本次生成任务，`gen.ParseSnapshot` 读取只读语义快照。逐个函数查询 `Route`，将数量写入一份 `.gen.lin` 文件。失败时用 `out.Error` 记录诊断，再用 `Emit` 返回状态。",
      "Create `tools/count/main.lin` under the package root. `gen.ReadInput` supplies the invocation and `gen.ParseSnapshot` reads the semantic snapshot. Look up `Route` on each function and emit the count in a `.gen.lin` file. Report failures with `out.Error` and return the status from `Emit`."),
    example("lin", "tools/count/main.lin", `import std.gen

pub fun Main() -> I64 {
    var out = gen.Output.New()
    let input = match gen.ReadInput() {
        .Ok(data) => data
        .Err(e) => {
            out.Error("lin.toml", 1, e.ToString())
            return out.Emit()
        }
    }
    let snap = match gen.ParseSnapshot(input.snapshotJson) {
        .Ok(data) => data
        .Err(e) => {
            out.Error("lin.toml", 1, e.ToString())
            return out.Emit()
        }
    }
    var count = 0
    for fn in snap.functions {
        if fn.GetAttr("Route") is .Some(_) {
            count += 1
        }
    }
    out.AddFile("routes.gen.lin", "const ROUTE_COUNT: I64 = \${count}\\n")
    out.Emit()
}`),
    example("bash", "CLI", "lin check\nlin run"),
    p("从包根目录运行以上命令，程序打印 `routes = 2`。再给第三个函数加上 `@Route(\"/details\")`，重新运行后会看到 `routes = 3`。若收到 `GEN001`，先检查清单中的 `entry` 与生成器返回的诊断。",
      "Run both commands from the package root. Expect `routes = 2`. Add a third function with `@Route(\"/details\")` and rerun to see `routes = 3`. For `GEN001`, check the manifest entry point and any diagnostic returned by the generator."),
    related(null, "11-5")),

  topic("ci", "把检查放进 CI", "Assemble a CI check",
    p("下面假定项目已提交匹配的锁文件。先确认执行的版本和目标，再检查源码、运行单元测试和文档测试。让 CI 在命令返回非零状态时停止。",
      "This sequence assumes a committed, up-to-date lockfile. Confirm the version and target first, then check the sources and run unit and documentation tests. Configure CI to stop on a nonzero exit."),
    example("bash", "CI", `lin version
lin fetch --locked
lin fmt --check .
lin check --locked --include-tests --deny-warnings
lin lint --locked --include-tests --deny-warnings
lin audit --locked --fail-on error
lin test --locked
lin test --locked --doc`),
    p('跨目标项目可为不同 `--target` 和 `--features` 建立独立任务。按团队约定加入<a href="#testing-diagnostics/coverage">覆盖率门槛</a>或<a href="#ai-tools/verify">可选规约验证</a>，保留失败时的诊断与种子。',
      'Use separate jobs for different `--target` and `--features` selections. Add a <a href="#testing-diagnostics/coverage">coverage threshold</a> or <a href="#ai-tools/verify">optional specification checks</a> as agreed by the team. Preserve failure diagnostics and seeds.'))
);

export const snapshots = topic("snapshots", "文本快照与回归测试", "Snapshots and regression tests",
  p("快照适合校验整段稳定的输出，例如报表或格式化结果。在测试中固定时间、顺序和路径，给每个快照一个明确的名称。",
    "Snapshots check a whole stable output, such as a report or formatted text. Control time, ordering and paths in the test. Give each snapshot a distinct name."),
  example("lin", "src/report_test.lin", `import std.testing

fun Report(n: I64) -> String { "items: \${n}\\n" }

@Test
fun TestReport(t: ^testing.Test) {
    t.Snapshot("empty-report", Report(0))
}`),
  example("bash", "CLI", `lin test -f TestReport --update-snapshots
lin test -f TestReport`),
  p("第一次运行会创建 `testdata/snapshots/empty-report.snap`。检查内容后把它和测试一起提交。正常测试只比较差异。输出有意调整后再用 `-u` 更新并审阅变更。",
    "The first command creates `testdata/snapshots/empty-report.snap`. Review and commit it with the test. Ordinary runs compare against it. After an intentional change, use `-u` and review the diff."));

export const properties = topic("properties", "用性质覆盖输入空间", "Check properties over many inputs",
  p("给 `Clamp` 写两类检查。边界样例直接说明期望值。随机输入同时检验结果范围和幂等性，即同一个值再次截断后保持不变。",
    "Check `Clamp` in two ways. Boundary examples give explicit answers. Generated inputs test both the range of the result and idempotence, meaning that clamping twice leaves the value unchanged."),
  example("lin", "src/clamp_test.lin", `import std.testing

fun Clamp(n: I64) -> I64 {
    if n < 0 { return 0 }
    if n > 100 { return 100 }
    n
}

@Test
fun TestClamp(t: ^testing.Test) {
    t.Equal(Clamp(-1), 0)
    t.Equal(Clamp(101), 100)
    t.ForAll { test, input =>
        let x = input.Range(-200, 200)
        let y = Clamp(x)
        test.Assert(y >= 0 && y <= 100)
        test.Equal(Clamp(y), y)
    }
}`),
  p("`t.ForAll` 默认跑 100 组，失败时尝试缩小输入。通过 `LIN_PROP_SEED` 重放种子，用 `LIN_PROP_CASES` 改变次数。若只允许部分输入，用 `test.Assume(condition)` 丢弃不满足前提的样本。排查失败时先保留反例，再写成固定回归测试。",
    "`t.ForAll` runs 100 trials by default and tries to shrink a failure. Replay with `LIN_PROP_SEED` or set the count with `LIN_PROP_CASES`. Use `test.Assume(condition)` to discard a trial outside the preconditions. Preserve failing inputs as regression examples."),
  related("ex-contract", "11-2"));

export const fuzzing = topic("fuzzing", "模糊测试与重放", "Fuzzing and replay",
  p("为解析器给出有效和无效的种子。拒绝错误输入是正常结果。如果第一次解析成功，重新编码出的文本应该也能解析。",
    "Seed a parser with valid and invalid inputs. Rejection of malformed text is expected. If parsing succeeds, the encoded value should parse again."),
  example("lin", "src/json_test.lin", `import std.testing
import std.json

@Fuzz
fun FuzzJson(f: ^testing.Fuzz) {
    f.Add("{}")
    f.Add("[")
    f.RunString { t, s =>
        match json.Parse(s) {
            .Ok(value) => t.Assert(json.Parse(value.Stringify()).IsOk())
            .Err(_) => {}
        }
    }
}`),
  example("bash", "CLI", `lin fuzz --list
lin fuzz -f FuzzJson --seed 42 --runs 200 --time 5s
lin fuzz -f FuzzJson --replay`),
  p("`lin test` 默认重放种子。`lin fuzz` 还会变异输入。用 `--max-len` 限制单次输入长度。出现失败时保留报告中的语料文件，用 `--input` 指定该文件重放。`--no-fuzz-seeds` 可在常规测试中跳过种子重放。",
    "`lin test` replays seeds by default. `lin fuzz` also mutates inputs. Limit individual inputs with `--max-len`. Save the reported corpus file and replay it with `--input`. Use `--no-fuzz-seeds` in ordinary tests to skip seed replay."),
  related(null, "11-2"));

export const coverage = topic("coverage", "覆盖率与运行时检查", "Coverage and runtime checks",
  p("在原生目标上分别运行以下任务。用行覆盖率找到还没有进入的错误分支，用运行时检查在实际执行路径里找问题。未执行的路径仍需补样例。",
    "Run these jobs separately on a native target. Use line coverage to find unvisited error paths and runtime checks to detect issues along executed paths. Add cases for paths the tests missed."),
  example("bash", "CLI", `lin test --cover --cover-profile coverage.lcov --cover-min 80
lin test --memcheck
lin test --ubsan
lin test --race`),
  table([["报告", "Report"], ["如何使用", "How to use it"]],
    ["`--cover`", ["查看行和函数覆盖率。示例将总行覆盖率门槛设为 80%，并写出 LCOV。", "Read line and function coverage. The example sets an 80% total line threshold and writes LCOV."]],
    ["`--memcheck`", ["检查非托管堆的越界、释放后使用和泄漏，优先检查分配与释放是否配对。", "Look for unmanaged heap bounds errors, use after free and leaks. Check allocation and release pairs."]],
    ["`--ubsan`", ["检查空指针、未对齐访问和越界移位，核对地址和位宽假设。", "Check null pointers, alignment and out-of-range shifts against assumptions about addresses and bit widths."]],
    ["`--race`", ["对照并发访问的两处调用栈检查同步关系。", "Compare the stacks of conflicting accesses to find missing synchronization."]]),
  related(null, "10-2"));

export const profiles = topic("profiles", "区分运行热点与分配热点", "CPU time versus allocations",
  p("同一个输入分别采集 CPU 栈与堆分配栈。CPU 热点帮助定位高频计算，分配热点帮助判断是否需要复用缓冲区。固定种子和样本数再比较两次结果。",
    "Collect CPU stacks and heap allocation stacks on the same input. CPU hot spots suggest where computation is concentrated. Allocation hot spots can suggest reusable buffers. Fix seeds and sample counts for comparisons."),
  example("bash", "CLI", `lin run --cpuprofile cpu.folded
lin run --heapprofile heap.folded
lin bench --samples 10 --heapprofile bench.folded`),
  p("使用支持 folded 栈的查看器按调用路径聚合结果。性能改动后再跑同一组基准，并保留测试验证行为。",
    "Aggregate the call paths with a viewer that accepts folded stacks. Rerun the same benchmarks after an optimization and keep tests to verify behavior."));

export const agentFlow = topic("workflow", "给助手设置检查顺序", "Give an assistant a review loop",
  p("先向助手说明允许改动的文件、要保持的接口和验收场景。它可以从同一工具链查接口、运行检查、返回结构化诊断。下面列出 `lin mcp` 提供的工具。",
    "State which files can change, which interfaces must remain stable and how to verify the result. An assistant can inspect APIs, run checks and return structured diagnostics from the same toolchain. These tools are available via `lin mcp`."),
  table([["步骤", "Step"], ["工具", "Tools"], ["应检查的结果", "What to review"]],
    [["查上下文", "Context"], "`lin_llms` · `lin_doc` · `lin_inspect`", ["当前 API、类型与文件位置", "Current APIs, types and file locations"]],
    [["选目标", "Target"], "`lin_targets`", ["目标是否支持所需运行时", "Runtime capabilities on the target"]],
    [["检验实现", "Validate"], "`lin_check` · `lin_test` · `lin_audit`", ["首条错误、失败用例和调用路径", "First diagnostic, failing case and call path"]],
    [["预览修复", "Preview"], "`lin_fix`", ["先传 `dry_run: true`，审阅变更", "Start with `dry_run: true` and inspect changes"]],
    [["可选规约", "Optional spec"], "`lin_spec_verify`", ["锁是否匹配、失败输入和种子", "Lock status, failing input and seed"]]),
  p('给 `lin_spec_verify` 传 `level`（`l1`、`l2` 或 `l3`）选择检查范围。L3 可指定 `solver`。<a href="#lin-spec/ci">查看请求示例</a>。要导出 Lean 4 工程，在本地执行 <a href="#lin-spec/l4">`lin spec export`</a>。',
    'Use `level` (`l1`, `l2` or `l3`) on `lin_spec_verify` to select checks. L3 also accepts `solver`. See the <a href="#lin-spec/ci">request example</a>. Run <a href="#lin-spec/l4">`lin spec export`</a> locally for a Lean 4 project.'),
  p("在可信项目里运行测试、生成器或自动修复。若没有 `.lins`，仍可使用其余工具完成常规开发。把验证结果与实际差异一起审阅。",
    "Run tests, generators and automated edits in trusted projects. All other tools work without `.lins` files. Review validation results alongside the actual diff."));

export const specControls = topic("controls", "控制规约验证与重放", "Control specification verification and replay",
  p("规约先于实现时，用 `--spec-only` 检查规约自身。实现就绪后用普通 `check` 比较签名并检查静态策略，再用 `verify` 运行示例、性质和状态机检查。",
    "Use `--spec-only` to check the specification before an implementation exists. With code in place, use ordinary `check` for signatures and static policies, then `verify` for examples, properties and state machines."),
  example("bash", "CLI", `lin spec check --spec-only
lin spec check --format json
lin spec verify --seed 42 --timeout 10000 --format json
lin spec verify --seed 42 --keep-gen ../check.gen.lin`),
  p("超时单位是毫秒。用同一种子、工具链和输入重放。`--keep-gen` 用于查看生成的验证程序，应将它放在源码目录外。锁文件只能揭示与审查基线的差异，修改规约及锁文件的权限仍由版本库管理。",
    "Timeouts are in milliseconds. Replay with the same seed, toolchain and inputs. Keep the generated verifier outside source directories when using `--keep-gen`. The lock detects differences from the reviewed baseline. The repository controls permission to change the specification and its lock."),
  example("toml", "lin.toml", `[spec]
entry = "specs"
timeout_ms = 5000
min_cases = 500

[spec.policies]
pure = ["unsafe", "alloc", "blocking", "fs", "net", "process"]`),
  p("默认可以把 `.lins` 放在源码旁，也可集中到 `entry` 指定的目录。`min_cases` 为生成测试设置有效用例数，和显式示例分开统计。`[spec.policies]` 让多份规约能用 `policy { forbid pure }` 引用同一组限制。完整的样例和状态机规则见附录 C。",
    "Place `.lins` files alongside source files or in the designated `entry` directory. `min_cases` sets the valid case count for generated tests, counted separately from explicit examples. With `[spec.policies]`, multiple specifications can reuse the same restrictions via `policy { forbid pure }`. Appendix C covers examples and state machines."),
  related("ex-contract", "appendix-c"));
