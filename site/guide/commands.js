import { options } from "./options.js";
import { chapter, example, p, table, topic } from "./topic.js";

// The task index and deep links share the same command list.
function command(id, path, usage, sample, zh, en) {
  const more = '<a href="#' + path + '">';
  return {
    id,
    entry: topic(id, "lin " + id, "lin " + id,
      p(zh, en),
      example("bash", "lin " + id + (usage ? " " + usage : ""), sample),
      ...options(id),
      p(more + "相关用法 →</a>", more + "See the walkthrough →</a>"))
  };
}

const groups = [
  [["创建与构建", "Develop"], [
    command("init", "getting-started/hello-world", "[options] [dir] [name]", "lin init --bin hello",
      "创建应用。可用 `--lib` 建库，`--shared` 或 `--static` 建原生库，`--bare` 建无运行时模板。目标目录和包名可以分别指定。",
      "Create an application. Use `--lib` for a library, `--shared` or `--static` for native libraries, and `--bare` for a runtime-free template. Directory and package name can differ."),
    command("check", "tooling/diagnostics", "[path] [options]", "lin check --include-tests --deny-warnings",
      "检查语法和类型，不输出二进制。`--include-tests` 纳入测试代码，`--deny-warnings` 让警告导致失败。可用 `--target` 检查其他目标。",
      "Check syntax and types without emitting a binary. Include tests with `--include-tests` and fail on warnings with `--deny-warnings`. Use `--target` to check another platform."),
    command("run", "cli-packages/build-run-check", "[path] [options] [-- args...]", "lin run . -- --port 8080",
      "编译并运行。`--` 后的参数交给程序。支持主机原生程序、`--target js` 和 `--target wasm32-wasi`，后两者需要相应的执行环境。",
      "Compile and run. Pass program arguments after `--`. Run natively or select `--target js` or `--target wasm32-wasi` with an appropriate runtime."),
    command("build", "targets/artifacts", "[path] [options]", "lin build . --target x86_64-linux -o server",
      "指定 `-o` 输出路径、`--target` 目标、`--opt` 优化模式和 `--cpu` 指令集。`-P` 传入构建参数。`--no-cache` 跳过构建缓存。",
      "Set the output with `-o`, target with `--target`, optimization with `--opt` and instruction profile with `--cpu`. Supply build parameters with `-P`. Bypass the build cache with `--no-cache`."),
    command("targets", "cli-packages/cross-compile", "[--format text|json]", "lin targets --format json",
      "列出目标、产物格式、指针位宽和运行时能力。可用 `--json` 获取相同的结构化输出。",
      "List targets, binary formats, pointer widths and runtime capabilities. `--json` also requests structured output."),
    command("patch", "hot-update-and-packages/hot-update-optin", "--baseline file [path]", "lin patch --baseline base.linmeta --patch-id 1 -o fix.lbc .",
      "对照热更新构建的 `.linmeta` 检查变更，输出 `.lbc`。保留与部署程序对应的基线。",
      "Check changes against the hot-update build’s `.linmeta` and emit an `.lbc` patch. Keep the baseline that matches the deployed program.")
  ]],
  [["质量与测试", "Quality and tests"], [
    command("fmt", "tooling/lint", "[--check|-w] [paths...]", "lin fmt --check src",
      "`--check` 有格式差异时返回 1。`-w` 或 `--write` 直接修改文件。可以传多个目录或文件。",
      "`--check` returns 1 on formatting differences. `-w` or `--write` modifies files in place. Pass one or more directories or files."),
    command("lint", "tooling/lint", "[path] [options]", "lin lint --include-tests --format sarif",
      "检查潜在缺陷。`--category` 可选 `correctness`、`suspicious` 或 `style`。`--only` 按诊断码筛选，`--deny-warnings` 把警告视为失败。",
      "Look for likely defects. Pick `correctness`, `suspicious` or `style` with `--category`. Filter codes with `--only` or fail on warnings with `--deny-warnings`."),
    command("fix", "tooling/lint", "[path] [options]", "lin fix --diff --only WARN002,LINT009",
      "默认写入修复，`--diff` 或 `--dry-run` 只预览。`--no-fmt` 跳过格式化。使用 `--unsafe` 前先检查相关变更。",
      "Applies fixes by default. Preview with `--diff` or `--dry-run`. `--no-fmt` skips formatting. Inspect affected code before opting into `--unsafe`."),
    command("audit", "tooling/audit", "[path] [options]", "lin audit --fail-on warning --format sarif",
      "审计不安全操作、外部调用、能力及 `core.audit` 声明。`--fail-on` 接受 `error`、`warning` 或 `none`。",
      "Audit unsafe operations, external calls, capabilities and `core.audit` declarations. Set `--fail-on` to `error`, `warning` or `none`."),
    command("test", "testing-diagnostics/unit-testing", "[path|mod.Test|dir/...] [options]", "lin test -f Parse --no-cache -v",
      "`--list` 仅列出测试，`-f` 按子串过滤，`-j` 指定并行度，`--fail-fast` 失败即停。另见 `--doc`、`-u`、`--cover`、`--race`、`--memcheck` 和 `--ubsan`。",
      "List tests with `--list`, filter by substring with `-f`, choose parallelism with `-j` and stop early with `--fail-fast`. Also see `--doc`, `-u`, `--cover`, `--race`, `--memcheck` and `--ubsan`."),
    command("bench", "testing-diagnostics/benchmarking", "[path|mod.Bench|dir/...] [options]", "lin bench --samples 10 --time 500ms --save before",
      "运行 `@Bench` 基准。用 `--warmup` 控制预热，`--compare before` 对比基线。支持 `--format table|md|json`。",
      "Run `@Bench` benchmarks. Set `--warmup`, then use `--compare before` for a saved baseline. Output supports `--format table|md|json`."),
    command("fuzz", "testing-diagnostics/fuzzing", "[path|mod.FuzzFn|dir/...] [options]", "lin fuzz -f FuzzJson --time 10s --seed 42",
      "变异 `@Fuzz` 的种子。用 `--runs` 限定次数、`--max-len` 限制长度、`--replay` 重放语料或 `--input` 重放单个文件。",
      "Mutate seeds for `@Fuzz`. Limit iterations with `--runs` or length with `--max-len`. Replay the corpus with `--replay` or a file with `--input`."),
    command("spec", "ai-tools/controls", "<check|verify|lock> [options] [path]", "lin spec check\nlin spec verify --format json --seed 42",
      "可选实验功能。`check` 检查旁路契约，`verify` 执行验证，`lock` 更新包根目录的 `.lins.lock`。更新锁前先审查契约。",
      "Optional and experimental. `check` validates sidecars, `verify` runs the checks and `lock` updates `.lins.lock` at the package root. Review the contracts before updating the lock.")
  ]],
  [["依赖与发布", "Packages"], [
    command("search", "cli-packages/manifest-deps", "[query] [options]", "lin search --pure grove",
      "搜索索引。`--pure` 限定纯 Lin 包。支持 `--registry`、`--offline` 和 `--format json`。",
      "Search a package index. `--pure` filters to pure Lin packages. Supports `--registry`, `--offline` and `--format json`."),
    command("info", "projects/sources", "<owner/name> [options]", "lin info lin-community/grove",
      "查看来源与已发布的版本。`--registry` 选择命名源，`--offline` 使用本地数据。",
      "Show the source and published versions. Select a named index with `--registry` or use cached data with `--offline`."),
    command("add", "cli-packages/manifest-deps", "<owner/name> [options] [dir]", "lin add lin-community/grove",
      "更新清单和锁。`--version` 指定约束，`--as` 指定导入别名，`--dev` 加入测试依赖，`--registry` 选源。",
      "Update the manifest and lock. Specify a constraint with `--version`, an alias with `--as`, a test dependency with `--dev` and a source with `--registry`."),
    command("remove", "projects/scopes", "<alias|owner/name> [dir]", "lin remove grove",
      "按别名或包名从常规或测试依赖中移除条目。同步移除对应的导入。",
      "Remove an ordinary or development dependency by alias or package name. Update the corresponding imports in your source."),
    command("fetch", "projects/reproduce", "[dir] [options]", "lin fetch --locked",
      "准备当前项目的依赖。`--locked` 要求锁文件已是最新。可指定 `--target` 和 `--features`。",
      "Prepare project dependencies. `--locked` requires an up-to-date lockfile. Select `--target` and `--features` as needed."),
    command("update", "projects/reproduce", "[dir] [-p package]", "lin update -p grove",
      "在版本约束内重新解析并更新 `lin.lock`。省略 `-p` 时检查所有依赖。",
      "Resolve versions within constraints and update `lin.lock`. Omit `-p` to consider all dependencies."),
    command("tree", "projects/shared", "[dir] [options]", "lin tree --format json",
      "查看依赖树和 Lin 版本约束。按平台解析时使用 `--target`。",
      "Display the dependency tree and Lin version constraints. Use `--target` for a particular platform."),
    command("why", "cli-packages/dependency-review", "<package|alias> [dir]", "lin why grove",
      "查找哪些路径引入了目标依赖。支持 `--target` 和 `--format json`。",
      "Trace the paths that bring a dependency into the graph. Supports `--target` and `--format json`."),
    command("vendor", "projects/reproduce", "[dir] [--out dir]", "lin vendor --locked",
      "复制依赖到 `vendor/` 或 `--out` 指定的目录。常规构建需显式选择 `--vendor` 才会使用项目的 vendor 目录。",
      "Copy sources into `vendor/` or the `--out` directory. Use `--vendor` to select the project’s vendor tree when building."),
    command("publish", "hot-update-and-packages/package-index", "[dir] [--dry-run]", "lin publish --dry-run",
      "预检包与版本。去掉 `--dry-run` 会推送发布标签。`--skip-semver-check` 跳过兼容性检查，使用前应独立确认版本变动。",
      "Preflight a package and version. Removing `--dry-run` pushes the release tag. `--skip-semver-check` bypasses compatibility checks, so verify version changes independently."),
    command("install", "projects/bins", "[source] [--bin name]", "lin install --list\nlin install --path . --bin kit-cli",
      "查看已安装工具，或从路径、`owner/name@version`、`--git` 构建并安装。`--force` 允许覆盖现有工具。",
      "List tools or build and install from a path, `owner/name@version` or `--git`. `--force` allows replacement of existing tools."),
    command("uninstall", "projects/bins", "<name>", "lin uninstall kit-cli",
      "按已安装的命令名卸载工具。项目依赖由 `lin remove` 管理。",
      "Uninstall a tool by its installed command name. Manage project dependencies with `lin remove`.")
  ]],
  [["文档与编辑器", "Docs and editors"], [
    command("doc", "tooling/docs", "[path] [options]", "lin doc src --format html -o api",
      "生成 HTML、Markdown（`md`）或 `llms` 接口文档。用 `--home-url` 指定 HTML 的首页链接。",
      "Generate HTML, Markdown (`md`) or `llms` API docs. Use `--home-url` to set the home link for HTML."),
    command("gen", "tooling/generation", "<path> [-o file.gen.lin]", "lin gen src -o preview.gen.lin",
      "查看生成的 Lin 源码，例如序列化实现。`-o` 指定写入路径。",
      "Inspect generated Lin source, such as serialization implementations. `-o` selects an output file."),
    command("inspect", "tooling/compatibility", "[path] [--format json]", "lin inspect --format json > baseline.json",
      "导出只读语义快照，可作兼容性检查基线。输出格式仍在实验阶段。",
      "Export a read-only semantic snapshot for use as a compatibility baseline. The format is experimental."),
    command("semver-check", "tooling/compatibility", "[path] [options]", "lin semver-check --baseline baseline.json",
      "对比公共 API。`--baseline` 读取旧快照，`--rev` 指定 Git 引用。可用 `--old-version` 和 `--new-version` 显式传入版本。",
      "Compare public APIs. Read an old snapshot with `--baseline` or select a Git ref with `--rev`. Supply versions explicitly with `--old-version` and `--new-version`."),
    command("lsp", "vscode-debug/language-server", "", "lin lsp",
      "为编辑器启动标准输入输出上的 JSON-RPC 语言服务器。由客户端管理该进程。",
      "Start the JSON-RPC language server over standard input and output. The editor manages this process."),
    command("mcp", "ai-tools/mcp", "", "lin mcp",
      "为支持 MCP 的助手启动 stdio 服务。将工作目录设为要检查的项目根目录。",
      "Start a stdio server for MCP clients. Set the working directory to the project root.")
  ]],
  [["安装与维护", "Maintenance"], [
    command("version", "getting-started/install", "", "lin version",
      "确认当前实际执行的编译器版本及主机目标。",
      "Show the active compiler version and host target."),
    command("doctor", "getting-started/environment", "", "lin doctor",
      "检查安装、工具链、系统库路径和主机工具。命令行和编辑器结果不一致时先比较环境。",
      "Diagnose the installation, toolchains, sysroot and host tools. Compare environments if the editor and terminal disagree."),
    command("toolchain", "projects/toolchain", "<list|install|use|remove>", "lin toolchain list\nlin toolchain install stable",
      "并排管理多个工具链。`install pre` 安装预发布版，`use <version>` 切换，`use system` 还原系统选择，`remove <version>` 删除指定版本。",
      "Manage side-by-side toolchains. `install pre` installs a prerelease, `use <version>` switches, `use system` restores system selection and `remove <version>` removes one version."),
    command("self", "getting-started/environment", "update [channel|version]", "lin self update stable",
      "下载并更新当前安装。`stable` 与 `latest` 均选择稳定版，`pre` 或 `--pre` 选择预发布版，也可传具体版本。",
      "Download and update the active installation. `stable` and `latest` select a stable release, `pre` or `--pre` selects a prerelease. An exact version also works."),
    command("clean", "targets/cache", "[--cache|--testcache|--all]", "lin clean",
      "默认清除项目的临时产物。`--testcache` 清理全局测试结果，`--cache` 清理全局构建及测试缓存。`--all` 还会移除本地产物，包括 `.lin/bin`，使用前先确认目录。",
      "Clean project scratch files by default. `--testcache` clears global test results, `--cache` clears global build and test caches. `--all` also removes local outputs including `.lin/bin`. Check the directory first.")
  ]]
];

export const overview = topic("cli-overview", "按任务查命令", "Find a command by task",
  p("`lin help` 列出当前安装的命令。点击命令查看参数和例子，或在终端用 `lin help build` 查完整选项。",
    "`lin help` lists installed commands. Follow a command for its arguments and examples, or use `lin help build` for the full option list."),
  p('`lin -h` 或 `lin --help` 显示总览，`lin -v` 或 `lin --version` 显示版本。用全局选项 `--error-format json` <a href="#tooling/diagnostics">逐行读取诊断</a>。',
    'Use `lin -h` or `lin --help` for an overview and `lin -v` or `lin --version` for the version. The global `--error-format json` option <a href="#tooling/diagnostics">streams diagnostics</a>.'),
  table([["任务", "Task"], ["命令", "Commands"]], ...groups.map(([group, items]) =>
    [group, items.map(({ id }) => '<a href="#commands/' + id + '"><code>' + id + '</code></a>').join(" ")])));

export const commands = chapter("commands", "命令速查", "Command reference",
  "搜索命令名或选项，例如 `lin test` 或 `--cover-min`。展开各命令的参数表可以查看用途。用 `lin help` 加命令名核对本机版本。",
  "Search for a command or flag such as `lin test` or `--cover-min`. Expand a command’s options to see what they do. Use `lin help` followed by the command to check your installed version.",
  ...groups.flatMap(([, items]) => items.map(item => item.entry))
);
