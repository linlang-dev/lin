// Each row pairs the spelling accepted by the CLI with its effect in this command.
// Share rows where the semantics match, e.g. package resolution across build tools.
import { table } from "./topic.js";

const flag = (syntax, zh, en) => ["`" + syntax + "`", [zh, en]];
const target = flag("--target <target>", "指定编译目标。可用 `lin targets` 查询。", "Choose a target name or alias from `lin targets`.");
const bare = flag("--bare", "按无运行时模式检查或构建。", "Check or build without the runtime.");
const std = flag("--std <dir>", "指定标准库源码所在目录。", "Use a specific standard library source directory.");
const param = flag("-P <key[=value]>", "传入构建参数。省略值时为真。", "Pass a build parameter. Omitting the value supplies true.");
const paramLong = flag("-P, --param <key[=value]>", ...param[1]);
const tests = flag("--include-tests", "同时检查测试上下文。", "Include the test context.");
const deny = flag("--deny-warnings", "有警告也以失败状态退出。", "Fail on warnings as well as errors.");
const format = flag("--format text|json", "选择终端文本或结构化报告。", "Choose terminal text or a structured report.");
const sarif = flag("--format text|json|sarif", "可输出 SARIF，供代码扫描工具读取。", "SARIF output is also available for code scanning.");
const only = flag("--only <codes>", "只处理指定诊断码，用逗号分隔。", "Limit processing to a comma-separated list of codes.");
const opt = flag("--opt <mode>", "选择 `default`、`speed`、`size` 或 `none`。", "Choose `default`, `speed`, `size` or `none`.");
const cpu = flag("--cpu <profile>", "指定目标 CPU 基线。发布前检查部署机器是否支持。", "Select a CPU baseline supported on the deployment machine.");
const pgo = flag("--pgo <file>", "应用 CPU 采样文件（`.pb.gz` / `.pb` / 折叠栈）引导热点内联、去虚化与块布局。", "Apply a CPU profile (`.pb.gz`, `.pb` or folded stacks) to guide inlining, devirtualization and block layout.");
const hot = flag("--hot-update", "为标记的代码启用热更新。", "Enable hot updates for opted-in code.");
const bypass = flag("--no-cache", "跳过构建缓存。", "Bypass the build cache.");
const race = flag("--race", "为并发访问插入竞争检测。", "Instrument accesses for race detection.");
const checks = [
  flag("--memcheck", "检查非托管堆越界、释放后使用和泄漏。", "Check unmanaged heap bounds, use after free and leaks."),
  flag("--ubsan", "检查空指针、错误对齐和移位范围。", "Check null pointers, alignment and shift bounds.")
];
const profiles = [
  flag("--cpuprofile <file>", "保存 CPU 采样的折叠栈。", "Write CPU samples as folded stacks."),
  flag("--heapprofile <file>", "保存堆分配的折叠栈。", "Write heap allocations as folded stacks.")
];
const locked = flag("--locked", "锁文件缺失或需要改写时失败。", "Fail if the lockfile is missing or needs updating.");
const offline = flag("--offline", "只从本地可用的来源解析，不联网。", "Use locally available sources without network access.");
const frozen = flag("--frozen", "同时使用 `--locked` 和 `--offline`。", "Combine `--locked` and `--offline`.");
const features = flag("--features <csv>", "用逗号分隔的列表替换根包默认功能。", "Replace the root package defaults with a comma-separated feature list.");
const resolution = [
  locked, offline, frozen,
  flag("--vendor", "显式使用随项目提供的 `vendor/`。", "Use the `vendor/` tree supplied with the project."),
  features
];
const registry = flag("--registry <name>", "选择命名的包来源。", "Select a named registry.");
const pre = flag("--pre", "选择最新预发布版。", "Select the latest prerelease.");
const seed = flag("--seed <n>", "固定随机种子以重放输入。", "Fix the random seed for replay.");
const list = flag("--list", "只列出找到的入口，不运行。", "List discovered targets without running them.");

const byCommand = {
  init: [
    flag("--bin", "创建可执行程序，默认使用此模板。", "Create an executable, the default template."),
    flag("--lib", "创建可供其他包导入的库。", "Create an importable Lin library."),
    flag("--shared, --static", "分别创建动态库或静态库模板。", "Create a shared or static library template, respectively."),
    flag("--bare", "从无运行时模板开始。", "Start with a runtime-free template.")
  ],
  check: [tests, deny, target, bare, param, format, std, ...resolution],
  run: [
    flag("-- <args...>", "后面的参数原样传给程序。", "Pass remaining arguments to the program."),
    flag("--target js|wasm32-wasi", "在对应的运行环境中执行。省略时运行宿主原生程序。", "Run under the corresponding runtime. The host native target is the default."),
    paramLong, hot,
    flag("--watch", "结合 `--hot-update` 监视源码改动。", "Watch for source changes with `--hot-update`."),
    ...profiles, opt, cpu, pgo, bare, race, ...resolution, bypass
  ],
  build: [
    flag("--target <target,...>", "用逗号分隔多个目标。", "List one or more targets, separated by commas."),
    flag("-o <path>", "指定单目标输出路径。一次构建多个目标时不能传入。", "Set an output path for a single target. Omit this for a multi-target build."),
    flag("--shared, --static", "选择动态库或静态库产物。", "Produce a shared or static library."),
    bare, paramLong, format,
    flag("--no-libc", "要求 Linux 静态 ELF64 不依赖动态 libc 符号。", "Require a Linux static ELF64 without dynamic libc symbols."),
    hot, flag("--emit-meta <file>", "写出热更新基线 `.linmeta`。", "Write a `.linmeta` hot-update baseline."),
    flag("--sourcemap", "为 JS 产物生成 `.mjs.map`。", "Emit a `.mjs.map` source map for JavaScript."),
    opt, cpu, pgo, flag("--soft-float", "在裸机目标上使用软件浮点运算。", "Use software floating-point operations on bare metal."),
    flag("--size-report", "查看各函数的代码大小和栈深度。", "Report per-function code size and stack depth."),
    flag("--inline-report", "查看内联决策和未内联原因。", "Report inlining decisions and missed opportunities."),
    flag("--strip", "从输出二进制中剥离内嵌调试信息。", "Strip embedded debug info sections from the output binary."),
    flag("--split-debug", "剥离主产物并输出伴随调试符号（`.pdb` / `.debug` / `.dSYM`）。", "Strip the main binary and emit sidecar debug symbols (`.pdb` / `.debug` / `.dSYM`)."),
    flag("--pdb", "为 Windows PE64 目标生成原生 `.pdb` 伴随符号与 `RSDS` 调试目录。", "Emit Windows native `.pdb` companion symbols and a PE64 `RSDS` debug directory."),
    race, ...checks, ...resolution, bypass
  ],
  targets: [format, flag("--json", "等价于 `--format json`。", "Shorthand for `--format json`.")],
  patch: [
    flag("--baseline <file.linmeta>", "传入部署时保存的基线，必填。", "Provide the baseline saved at deployment. Required."),
    flag("--patch-id <n>", "指定补丁编号。", "Set the patch identifier."),
    flag("-o <file.lbc>", "指定输出补丁路径。", "Choose the output patch path.")
  ],
  fmt: [
    flag("--check", "只检查。有格式差异时退出码为 1。", "Check only. Differences give exit status 1."),
    flag("-w, --write", "直接改写文件。", "Format files in place.")
  ],
  lint: [
    flag("--category <name>", "限定为 `correctness`、`suspicious` 或 `style`。", "Select `correctness`, `suspicious` or `style`."),
    only, sarif, tests, deny, target, bare, param, std, ...resolution
  ],
  fix: [
    flag("--diff, --dry-run", "预览修复，保留原文件。", "Preview fixes without modifying files."),
    flag("--check", "检测是否仍有可自动修复的问题。", "Check for remaining automated fixes."),
    flag("--unsafe", "允许可能改变行为的修复。先查看差异。", "Allow fixes that may change behavior. Inspect the diff first."),
    only, flag("--no-fmt", "应用修复后跳过格式化。", "Skip formatting after applying edits."),
    format, tests, target, bare, param, std, ...resolution
  ],
  audit: [
    flag("--fail-on <level>", "以 `error`、`warning` 或 `none` 控制失败阈值。", "Choose a failure threshold of `error`, `warning` or `none`."),
    sarif, tests, target, bare, param, std, ...resolution
  ],
  test: [
    flag("-f <name>", "按测试名子串筛选。", "Select tests by name substring."),
    flag("-v", "显示每个测试的结果。", "Show individual test results."),
    flag("-j <n>", "设置并行度。可用 `LIN_MAXPROCS` 配置默认值。", "Set parallelism. `LIN_MAXPROCS` configures the default."),
    list, flag("--fail-fast", "失败后停止调度后续测试。", "Stop scheduling tests after a failure."),
    flag("--doc", "执行文档注释里的 Lin 代码块。", "Run Lin fences in documentation comments."),
    flag("-u, --update-snapshots", "创建或改写快照基线。提交前审阅差异。", "Create or replace snapshot baselines. Review the changes."),
    flag("--no-fuzz-seeds", "跳过 `@Fuzz` 种子回放。", "Skip replay of `@Fuzz` seeds."),
    flag("--cover", "收集行和函数覆盖率。", "Collect line and function coverage."),
    flag("--cover-profile <file>", "写入合并的 LCOV 报告。", "Write a merged LCOV report."),
    flag("--cover-min <percent>", "总行覆盖率低于阈值时失败。", "Fail below the total line coverage threshold."),
    race, ...checks, ...profiles, target, cpu, paramLong, format, ...resolution,
    flag("--no-cache", "忽略测试结果缓存。", "Bypass cached test results.")
  ],
  bench: [
    flag("--samples <n>", "指定采样次数。", "Set the sample count."),
    flag("--time <duration>", "设置采样时长，例如 `500ms` 或 `2s`。", "Set the sampling duration, e.g. `500ms` or `2s`."),
    flag("--warmup <duration>", "指定开始测量前的预热时长。", "Choose a warmup interval before measurement."),
    flag("--save <name>", "保存具名基线。", "Save a named baseline."),
    flag("--compare <name>", "与已保存的基线比较。", "Compare with a saved baseline."),
    flag("--format table|md|json", "输出表格、Markdown 或 JSON。", "Print a table, Markdown or JSON."),
    opt, cpu, pgo, ...profiles, param
  ],
  profile: [
    flag("--cpu, --heap", "仅采集 CPU 采样或仅采集堆分配统计。", "Collect only CPU samples or only heap allocation profiles."),
    flag("--format text|folded|pprof|json", "选择输出格式，默认 `text`。", "Choose output format (`text` by default)."),
    flag("-o <path>", "输出文件路径；`.pb.gz` 或 `.pb` 默认使用 `pprof`。", "Output path; `.pb.gz` or `.pb` implies `--format pprof`."),
    flag("--top <n>", "限制文本或 JSON 摘要表行数。", "Limit rows in text or JSON summary tables."),
    opt,
    flag("--target-cpu <profile>", "指定目标 CPU 基线（透传给 `lin build --cpu`）。", "Select a target CPU baseline (forwarded to `lin build --cpu`)."),
    bare, std,
    flag("--runtime <dir>", "指定运行时源码所在目录。", "Use a specific runtime source directory."),
    paramLong, ...resolution, bypass
  ],
  fuzz: [
    flag("-f, --filter <name>", "按名称子串选择 `@Fuzz` 入口。", "Select `@Fuzz` targets by name substring."),
    flag("--time <duration>", "每个入口的时长，默认 `30s`。", "Time budget per target, `30s` by default."),
    flag("--runs <n>", "限制每个入口的迭代次数。`0` 表示按时间控制。", "Cap iterations per target. `0` uses the time budget."),
    seed, flag("--max-len <bytes>", "限制变异后的输入长度，默认 4096 字节。", "Limit mutated input length, 4096 bytes by default."),
    flag("--replay", "只重放种子和语料，不产生变异。", "Replay seeds and corpora without mutation."),
    flag("--input <file>", "重放一个文件，隐含 `--replay`。", "Replay a single file. Implies `--replay`."),
    list, ...checks, paramLong, opt, ...resolution, bypass
  ],
  spec: [
    flag("check --spec-only", "只检查规约自身，允许尚无实现。", "Check specifications before an implementation exists."),
    flag("verify --level l1|l2|l3", "依次为静态检查、运行测试、尝试有界证明。显式的函数模式会影响 L3。", "Select static checks, executable tests or bounded verification. Explicit function modes affect L3."),
    flag("verify --solver builtin|z3|cvc5", "覆盖 `[spec].solver`，默认使用内置求解器。", "Override `[spec].solver`. The built-in solver is the default."),
    flag("verify --seed <n>", ...seed[1]),
    flag("verify --timeout <ms>", "设置验证超时，单位毫秒。", "Set the verification timeout in milliseconds."),
    flag("verify --keep-gen <file>", "保留生成的验证代码用于排查。", "Keep the generated verifier for inspection."),
    flag("export --backend lean4", "导出 Lean 4 定义和待证明的定理。", "Export Lean 4 definitions and theorem statements."),
    flag("export --out <dir>", "指定导出目录，默认是 `.lin/spec-export/lean4`。", "Choose an output directory. Defaults to `.lin/spec-export/lean4`."),
    flag("check, verify, export", "以下选项由三个子命令共用。`lock` 在包根目录更新锁。", "These three subcommands share the options below. `lock` updates the package-root lock."),
    format, target, std, flag("--runtime <dir>", "指定运行时源码目录。", "Select a runtime source directory.")
  ],
  search: [flag("--pure", "只列出纯 Lin 包。", "List pure Lin packages."), registry, offline, format],
  info: [registry, offline, format],
  add: [
    flag("--version <requirement>", "设置版本约束。", "Set the version requirement."),
    flag("--as <alias>", "指定本地依赖别名。", "Choose a local dependency alias."),
    flag("--dev", "写到 `[dev-dependencies]`。", "Add to `[dev-dependencies]`."),
    registry
  ],
  fetch: [target, locked, offline, frozen, features],
  update: [flag("-p <alias|owner/name>", "限制到指定依赖。", "Update a specific dependency."), target, offline, features],
  tree: [target, format],
  why: [target, format],
  vendor: [flag("--out <dir>", "选择复制目标，默认 `vendor/`。", "Set the destination, default `vendor/`."), target, locked, offline, frozen, features],
  publish: [
    flag("--dry-run", "只做发布检查，不推送标签。", "Run publication checks without pushing a tag."),
    flag("--skip-semver-check", "跳过 API 版本兼容性检查。请单独审查接口差异。", "Skip the API version check. Review compatibility separately.")
  ],
  install: [
    flag("--list", "列出已安装的工具。", "List installed tools."),
    flag("--path <dir>", "从本地目录构建。", "Build from a local directory."),
    flag("--git <url>", "从指定 Git 仓库安装。", "Install from a Git repository."),
    flag("--bin <name>", "从多个入口中选择一个命令。", "Choose a single command from a multi-binary package."),
    registry, flag("--force", "允许覆盖已有工具。", "Allow replacing an existing tool.")
  ],
  doc: [
    flag("--format html|md|llms", "生成 HTML、Markdown 或 `llms.txt`。", "Emit HTML, Markdown or `llms.txt`."),
    flag("--home-url <url>", "指定 HTML 站点的首页链接。", "Set the home link for HTML pages."),
    flag("-o <path>", "指定输出目录或文件。", "Select an output directory or file.")
  ],
  gen: [flag("-o <file.gen.lin>", "将生成的源代码写到指定文件。", "Write generated source to the given file.")],
  inspect: [flag("--format json", "输出机器可读的语义快照。", "Emit a machine-readable semantic snapshot."), std, ...resolution],
  "semver-check": [
    flag("--baseline <old.json>", "读取由 `lin inspect` 生成的旧快照。", "Read a previous `lin inspect` snapshot."),
    flag("--rev <git-ref>", "用 Git 修订替代快照作为基线。", "Use a Git revision in place of a baseline file."),
    flag("--old-version <v>", "指定基线版本。", "Specify the baseline version."),
    flag("--new-version <v>", "指定拟发布的版本。", "Specify the proposed release version."),
    format, target, bare, param, std, ...resolution
  ],
  toolchain: [flag("install --pre", ...pre[1])],
  self: [pre, flag("--force", "即使版本相同也重新安装。", "Reinstall even if the active version matches.")],
  clean: [
    flag("--cache", "清除全局构建缓存和测试缓存。", "Clear global build and test caches."),
    flag("--testcache", "仅清除全局测试结果缓存。", "Clear only the global test result cache."),
    flag("--all", "同时清除本地构建输出和全局缓存。", "Clear local build outputs and global caches.")
  ]
};

export function options(id) {
  const rows = byCommand[id];
  if (!rows) return [];
  const block = table([["参数", "Option"], ["说明", "Effect"]], ...rows);
  for (const language of Object.values(block)) language.options = id;
  return [block];
}

// Use the long spelling when a row documents both forms of the same option.
export function optionId(label) {
  return label.match(/--[a-z][a-z-]*/)?.[0] ?? label.match(/-[a-zA-Z]\b|--(?= )/)?.[0];
}
