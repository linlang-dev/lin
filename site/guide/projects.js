import { chapter, example, p, related, table, topic } from "./topic.js";

export const projects = chapter("projects", "项目结构与依赖", "Projects and dependencies",
  "从一个包开始，分离库和命令，按目标选择依赖，最后让不同机器能复现同一次构建。各节清单片段按所在项目分别使用。",
  "Start with a package, separate libraries from commands, select dependencies by target and reproduce builds across machines. Each manifest fragment belongs to the project in its section.",

  topic("layout", "包、模块与可见性", "Packages, modules and visibility",
    p("用 `lin init demo` 建立应用。`lin.toml` 的 `[package]` 指定包名和入口目录，默认入口是 `src`。同目录的源文件共享模块作用域。要拆出子模块，新建目录，从包名开始写导入路径。",
      "Start an application with `lin init demo`. The `[package]` table in `lin.toml` defines the name and entry directory, which defaults to `src`. Files in one directory share a module. For a submodule, create a directory and import it through the package name."),
    example("toml", "demo/lin.toml", `[package]
name = "demo"
version = "0.1.0"
entry = "src"`),
    example("lin", "demo/src/pricing/price.lin", `const UNIT = 3

internal fun Price(count: I64) -> I64 { count * UNIT }`),
    example("lin", "demo/src/main.lin", `import demo.pricing

pub fun Main() -> I64 {
    Println("total: \${pricing.Price(4)}")
    0
}`),
    p("在 `demo` 运行 `lin run` 会打印 `total: 12`。`UNIT` 只对 `pricing` 模块可见，`internal` 允许同包调用。向其他包暴露的声明使用 `pub`。包名中的连字符在导入时写成下划线，例如 `my-kit` 对应 `my_kit`。",
      "Run `lin run` in `demo` for `total: 12`. Only `pricing` can see `UNIT`. `internal` allows access within the package. Use `pub` for other packages. A hyphen in a package name becomes an underscore in imports, as in `my-kit` and `my_kit`."),
    related(null, "3-4")),

  topic("manifest", "lin.toml 配置索引", "lin.toml reference",
    p("把 `lin.toml` 放在包根目录。下面的项目在 `src` 中包含一个 `pub fun Main() -> I64`。在根目录直接运行 `lin build`，可在 `.lin/bin` 下按目标找到两份产物。用 `--target` 覆盖目标列表。`lin run` 和显式指定 `-o` 的构建都不采用这份列表。",
      "Put `lin.toml` in the package root. This example has a `pub fun Main() -> I64` under `src`. Run `lin build` at the root and look under `.lin/bin` for the two target-specific outputs. Override the list with `--target`. It does not apply to `lin run` or to builds with an explicit `-o`."),
    example("toml", "lin.toml", `[package]
name = "demo"
version = "0.1.0"
lin = ">=0.21.0, <1.0.0"
entry = "src"
targets = ["x86_64-linux", "wasm32-wasi"]`),
    table([["`[package]` 字段", "Field in `[package]`"], ["含义", "Meaning"]],
      ["`name`, `version`", ["包名与包的 SemVer 版本。`lin` 另行限制编译器版本。", "The package name and its SemVer version. `lin` constrains the compiler separately."]],
      ["`description`, `license`", ["发布到索引时展示的描述与许可证信息。", "Description and license metadata for the package index."]],
      ["`entry`, `targets`", ["默认入口目录和构建目标列表。用 `lin targets` 检查名称。", "Default entry directory and build targets. Check names with `lin targets`."]],
      ["`shared`, `static`", ["要发布原生库时选择动态库或静态库。一次只选择一种。", "For native libraries select either shared or static output."]],
      ["`bare`, `unsafe`", ["前者构建无运行时程序。后者允许包内函数体默认使用不安全操作，公开接口的调用约束由声明决定。", "`bare` omits the runtime. `unsafe` allows unsafe operations in function bodies by default. Public declarations determine caller obligations."]],
      ["`no_libc`, `sourcemap`", ["分别控制 Linux 无 libc 链接要求和 JavaScript 源码映射。", "Require libc-free linking on Linux or emit JavaScript source maps, respectively."]],
      ["`hot_update`", ["配合 `--hot-update` 让包内函数参与<a href=\"#hot-update-and-packages/hot-update-optin\">热更新</a>。", "Opt the package into <a href=\"#hot-update-and-packages/hot-update-optin\">hot updates</a> with `--hot-update`."]],
      ["`index`", ["默认依赖索引。优先于 `LIN_INDEX_URL`，都未设置时使用公共索引。要发布到公共索引，请使用公共来源并移除此覆盖项。", "Default dependency index. Takes priority over `LIN_INDEX_URL`, then the public default. Remove this override and use public sources before publishing to the public index."]]),
    table([["其他配置表", "Other tables"], ["用法与示例", "Usage and examples"]],
      ["`[dependencies]`, `[dev-dependencies]`, `[target.…]`", ['<a href="#projects/scopes">按构建上下文引入依赖</a>', '<a href="#projects/scopes">Select dependencies by context</a>']],
      ["`[features]`, `[params]`", ['<a href="#projects/features">功能开关</a>与<a href="#compile-time/params">构建参数</a>', '<a href="#projects/features">Features</a> and <a href="#compile-time/params">build parameters</a>']],
      ["`[workspace]`, `[workspace.dependencies]`", ['<a href="#projects/shared">设置成员与共享依赖</a>', '<a href="#projects/shared">Members and shared dependencies</a>']],
      ["`[registries.name]`", ['<a href="#projects/sources">选择命名源</a>', '<a href="#projects/sources">Choose a named registry</a>']],
      ["`[[bin]]`, `[[generators]]`", ['声明<a href="#projects/bins">多个命令</a>或注册<a href="#tooling/generation">生成器</a>', 'Declare <a href="#projects/bins">commands</a> or register <a href="#tooling/generation">generators</a>']],
      ["`[audit]`, `[spec]`, `[spec.policies]`", ['<a href="#tooling/audit">审计规则</a>与<a href="#ai-tools/controls">可选契约</a>', '<a href="#tooling/audit">Audits</a> and <a href="#ai-tools/controls">optional contracts</a>']],
      ["`[memory]`", ['配置<a href="#targets/firmware">裸机内存布局</a>', 'Configure a <a href="#targets/firmware">bare-metal memory map</a>']]),
    related(null, "3-3")),

  topic("toolchain", "选择编译器与环境变量", "Compiler selection and environment",
    p("`[package]` 下的 `lin = \"0.21.0\"` 表示编译器至少为 0.21.0，等价于 `lin = \">=0.21.0\"`。精确指定时写 `lin = \"=0.21.0\"`。依赖表里单独的版本号默认就是精确版本。工具链匹配会去掉编译器版本末尾的 `-dev`。",
      "In `[package]`, `lin = \"0.21.0\"` means a minimum compiler version, equivalent to `lin = \">=0.21.0\"`. For an exact requirement use `lin = \"=0.21.0\"`. In a dependency table a plain version is already exact. Compiler matching strips a trailing `-dev`."),
    p("在包根目录执行 `lin check` 时，显式的 `LIN_TOOLCHAIN` 版本优先。否则先用当前编译器检查项目要求，不满足时再寻找已安装的兼容版本。没有项目要求时，从 `$LIN_HOME/bin` 启动的全局入口才会采用 `lin toolchain use` 设置的默认值。`lin version` 显示启动的二进制本身。",
      "For `lin check` in the package root an explicit `LIN_TOOLCHAIN` version takes priority. Otherwise the current compiler checks the project requirement and looks for an installed match if needed. Without a project requirement, the global entry point in `$LIN_HOME/bin` honors the default set by `lin toolchain use`. `lin version` reports the executable you invoked."),
    example("bash", "CLI", `lin toolchain list
lin doctor
lin check --offline`),
    p("遇到 `PKG010` 时，先核对清单和终端调用的可执行文件。`LIN_TOOLCHAIN=local` 禁止自动切换，仍检查项目要求。`LIN_TOOLCHAIN=auto` 在缺少匹配版本时还会尝试安装。离线环境应提前安装所需版本，再使用 `local`。",
      "For `PKG010`, check the manifest and the executable selected by the shell. `LIN_TOOLCHAIN=local` keeps the current compiler and still checks the requirement. `LIN_TOOLCHAIN=auto` can also attempt installation if a match is missing. For offline use, provision the compiler first and select `local`."),
    table([["环境变量", "Environment"], ["生效位置", "Effect"]],
      ["`LIN_HOME`", ["工具链、配置和依赖源码的根目录，默认为用户目录下的 `.lin`。", "Root for toolchains, configuration and dependency sources. Defaults to `.lin` under the user’s home."]],
      ["`LIN_SYSROOT`", ["显式指定系统库根目录。路径无效时先修正或清除此变量。", "Override the sysroot. Fix or unset an invalid path first."]],
      ["`LIN_STD_DIR`, `LIN_RUNTIME_DIR`", ["调试库源码时可覆盖标准库、运行时目录。确保两者与编译器匹配。", "Override standard library and runtime directories for source development. Use revisions matching the compiler."]],
      ["`LIN_CACHE_DIR`, `LIN_TMPDIR`", ["分别指定构建缓存目录与运行、测试使用的临时工作目录。", "Choose the build cache and the temporary workspace for runs and tests, respectively."]],
      ["`LIN_CACHE=0`, `LIN_LMOD=0`", ["排查缓存问题时，前者关闭构建缓存，后者单独禁用模块缓存。", "For cache troubleshooting, disable build caching or just the module cache, respectively."]],
      ["`LIN_INDEX_URL`, `LIN_REGISTRY_TEAM`, `LIN_VENDOR`", ['参见<a href="#projects/sources">索引选择</a>与<a href="#projects/reproduce">离线构建</a>。', 'See <a href="#projects/sources">registry selection</a> and <a href="#projects/reproduce">offline builds</a>.']],
      ["`LIN_MAXPROCS`, `LIN_PROP_SEED`, `LIN_PROP_CASES`", ['控制并行度、<a href="#testing-diagnostics/properties">性质测试</a>的种子与用例数。', 'Set parallelism, the seed and case count for <a href="#testing-diagnostics/properties">property tests</a>.']])),

  topic("scopes", "本地路径、测试依赖与平台依赖", "Local, test and target dependencies",
    p("当两个包同时开发时，让别名指向相对于清单的目录。下面的 `utils` 来自相邻包，`fixture` 只供本包的测试使用，`winapi` 只在 Windows 目标上参与解析。",
      "When two packages evolve together, point an alias to a directory relative to the manifest. Here `utils` is a sibling package, `fixture` belongs to this package’s tests, and `winapi` is resolved for Windows targets."),
    example("toml", "lin.toml", `[dependencies]
utils = { path = "../utils" }

[dev-dependencies]
fixture = "../fixture"

[target.windows.dependencies]
winapi = "../winapi"`),
    p("运行 `lin check` 检查常规构建，再用 `lin check --include-tests` 检查测试上下文。用 `lin add --dev` 添加索引中的测试库。下游包不会继承你的测试依赖。平台专用的导入也应放进相应的 `@file:When` 文件。",
      "Use `lin check` for the ordinary build and `lin check --include-tests` for the test context. Add an indexed test helper with `lin add --dev`. Downstream users do not inherit test dependencies. Put target-specific imports behind a corresponding `@file:When` gate."),
    related("when-target", "3-3")),

  topic("features", "可选依赖与功能开关", "Optional dependencies and features",
    p("`[features]` 给本包的功能命名。这个包默认只开 `basic`。启用 `web` 时同时解析可选依赖 `adapter`。将需要它的导入和实现放在同一份条件源文件里。",
      "`[features]` names features for a single package. Here only `basic` is enabled by default. Selecting `web` also resolves the optional `adapter` dependency. Keep its imports and implementation together in a gated file."),
    example("toml", "lin.toml", `[dependencies]
adapter = { path = "../adapter", optional = true }

[features]
default = ["basic"]
basic = []
web = ["adapter"]`),
    example("lin", "src/web.lin", `@file:When(BuildTarget.Feature("web"))
import adapter

pub fun WebName() -> String { adapter.Name() }`),
    example("bash", "CLI", `lin check
lin check --features web
lin check --features basic,web
lin check --features=`),
    p("四次分别检查默认、仅 web、两项和空集。显式的 `--features` 替换根包的默认集合。同名开关不会自动传给依赖。在依赖表中用 `features = [\"web\"]` 选择依赖自己的功能，用 `features = []` 关闭其默认功能。",
      "The four checks use the default, just web, both features and the empty set. An explicit `--features` replaces the root defaults. Identically named features in dependencies stay independent. In a dependency entry, `features = [\"web\"]` selects that package’s feature and `features = []` disables its defaults."),
    related(null, "11-3")),

  topic("shared", "工作区共享依赖与锁", "Sharing dependencies and a lockfile",
    p('在<a href="#cli-packages/workspaces">工作区</a>里将共同使用的来源写入根清单。在各成员包中按别名显式继承它。这里 `shared` 的相对路径从工作区根目录解析。',
      'In a <a href="#cli-packages/workspaces">workspace</a>, list shared sources in the root manifest and opt in by alias in individual members. The relative path for `shared` here is based at the workspace root.'),
    example("toml", "lin.toml", `[workspace]
members = ["server", "client"]

[workspace.dependencies]
shared = "./shared"`),
    example("toml", "server/lin.toml", `[package]
name = "server"
version = "0.1.0"

[dependencies]
shared = { workspace = true }`),
    p("成员共享根目录的 `lin.lock`。版本约束需要有交集。定位冲突时，在成员目录运行 `lin tree` 查看各条约束，用 `lin why shared` 检查引入路径。修改依赖以后回到根目录检查所有成员。",
      "Members share the root `lin.lock`. Version constraints need to overlap. Run `lin tree` in a member to inspect constraints and `lin why shared` to trace incoming paths. Recheck all members from the root after changing dependencies."),
    related(null, "3-3")),

  topic("sources", "命名源与私有包", "Named registries and private packages",
    p("团队索引可以定义在包、工作区或 `$LIN_HOME/config.toml`。命名源按这个顺序查找，最后尝试对应的环境变量，例如 `LIN_REGISTRY_TEAM`。下面的 URL 和包名需要换成实际值。",
      "Define a team index in the package, workspace or `$LIN_HOME/config.toml`. A named registry is looked up in that order, then via an environment variable such as `LIN_REGISTRY_TEAM`. Substitute a real index and package for these placeholders."),
    example("toml", "lin.toml", `[registries.team]
index = "https://packages.example.org/index"

[dependencies]
schema = { pkg = "team/schema", version = "^1.0.0", registry = "team" }`),
    example("bash", "CLI", `lin search schema --registry team
lin info team/schema --registry team
lin add team/schema --registry team`),
    p("已有手写依赖时直接运行 `lin fetch`。使用 `lin add` 会修改清单。通过本机的 Git 凭据配置访问受限仓库，避免把凭据写进可提交的 URL。",
      "With a handwritten entry, run `lin fetch` directly. `lin add` edits the manifest. Configure Git access locally for restricted repositories and keep credentials out of committed URLs.")),

  topic("reproduce", "锁定、缓存与离线构建", "Locked and offline builds",
    table([["选项", "Option"], ["约束", "Constraint"]],
      ["`--locked`", ["缺少锁或锁与清单不匹配时失败。允许下载缺少的源码。", "Fail on a missing or stale lock. Missing sources can be downloaded."]],
      ["`--offline`", ["不访问网络。依赖必须已在本地可用。", "Disable network access. Sources must already be local."]],
      ["`--frozen`", ["同时要求 `--locked` 和 `--offline`。", "Require both `--locked` and `--offline`."]],
      ["`--vendor`", ["从准备好的 `vendor/` 选择依赖，也可设 `LIN_VENDOR=1`。", "Read dependencies from a prepared `vendor/` tree. Also available as `LIN_VENDOR=1`."]]),
    example("bash", "CLI", `lin fetch --locked
lin vendor --locked
lin build --vendor --frozen`),
    p("在能访问依赖的机器上执行前两步，把项目连同锁文件和 `vendor/` 交给离线环境执行最后一步。若目标或功能开关不同，准备依赖时也要带上对应的 `--target` 和 `--features`。有意升级单个依赖时用 `lin update -p grove`，随后审查锁文件差异。",
      "Run the first two commands where sources are available. Transfer the project, lockfile and `vendor/` tree for the last step offline. Prepare dependencies with matching `--target` and `--features`. To upgrade one dependency intentionally, use `lin update -p grove` and review the lockfile diff.")),

  topic("bins", "一个包提供多个命令", "Multiple commands in one package",
    p("把共享逻辑放在 `src`，两个入口目录各有自己的 `pub fun Main()`。命令通过 `import mykit` 复用包内库。`[[bin]]` 分别指定安装名称和入口。",
      "Put shared logic in `src` and a separate `pub fun Main()` in each command directory. Both can `import mykit`. Each `[[bin]]` declares an installed command name and an entry directory."),
    example("toml", "lin.toml", `[package]
name = "mykit"
version = "0.1.0"
entry = "src"

[[bin]]
name = "kit-cli"
entry = "cmd/cli"

[[bin]]
name = "kit-srv"
entry = "cmd/srv"`),
    example("bash", "CLI", `lin install --path . --bin kit-cli
lin install --list
lin uninstall kit-cli`),
    p("以上命令按顺序安装、列出和卸载。省略 `--bin` 会安装包中声明的所有命令。默认安装目录为 `$LIN_HOME/bin`，请确保它在 PATH 中。`lin add` 用来添加源代码依赖。",
      "These commands install, list and remove a tool in order. Omitting `--bin` installs all declared commands. Put the default `$LIN_HOME/bin` directory on PATH. Use `lin add` for source dependencies."))
);
