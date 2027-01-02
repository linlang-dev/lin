import { chapter, example, p, related, table, topic } from "./topic.js";
import {
  commands, compareCounter, corrected, original, results, settings, specification, verificationRequest
} from "../lin-spec/counter.js";
import { proof, skeleton } from "../lin-spec/lean.js";

// Each section in this chapter has its own reading page and stable subsection links.
function heading(id, zh, en) {
  return { zh: { id, h3: zh }, en: { id, h3: en } };
}

function page(id, zh, en, leadZh, leadEn, ...blocks) {
  const result = topic(id, zh, en, ...blocks);
  result.zh.lead = leadZh;
  result.en.lead = leadEn;
  return result;
}

export const linSpec = chapter("lin-spec", "Lin Spec 程序规约", "Lin Spec",
  "用一个 U8 计数器对比静态检查、生成测试、有界验证和 Lean 4 导出。Lin Spec 是可选的实验功能。",
  "Follow a U8 counter through static checks, generated tests, bounded verification and Lean 4 export. Lin Spec is optional and experimental.",

  page("start", "编写第一份规约", "Write a specification",
    "规约描述程序应满足的条件。把它写进独立的 .lins 文件，按需验证关键代码。函数的前置条件和后置条件共同构成函数契约。",
    "A specification states what the program must do. Write it in a separate .lins file for code you want to verify. A function’s preconditions and postconditions form its contract.",
    heading("package", "准备库项目", "Set up a library"),
    p("Lin Spec 是可选的实验功能。先用 `lin help spec` 查看工具链支持的级别。本章的 L3 与 L4 示例需要帮助中列出 `--level` 和 `export`。",
      "Lin Spec is optional and experimental. Check `lin help spec` for the levels your toolchain supports. The L3 and L4 examples require a version listing `--level` and `export`."),
    p('计数器每次加一，到 255 后保持不变。先建一个库，在包根目录运行本章的命令。也可以先看<a href="../lin-spec/index.html">前后对照</a>。',
      'The counter increments by one and stops at 255. Create a library and run the remaining commands from its root. For a visual walkthrough, see <a href="../lin-spec/index.html">the two implementations</a>.'),
    example("bash", "CLI", "lin init --lib counter\ncd counter"),
    p("在生成的 `lin.toml` 末尾追加下面两行。保留模板中的 `Add` 函数和测试，另外新建两个文件。",
      "Append the two lines below to the generated `lin.toml`. Keep the sample `Add` function and its test. Create two more files."),
    example("toml", "lin.toml", settings),
    heading("rules", "写下递增规则", "Specify the increment"),
    example("lins", "src/counter.lins", specification),
    p("`spec module .` 指向当前模块。`ensures(y)` 给返回值命名。第一条要求结果不减，第二条要求未到上限时恰好加一。由于 `U8` 最大为 255，两条合起来也确定了上限处的结果。",
      "`spec module .` selects the current module. `ensures(y)` names the result. The first condition prevents a decrease. The second requires a step of exactly one below the limit. Since 255 is the largest `U8`, these conditions also determine the result at the limit."),
    heading("implementation", "添加实现", "Add the implementation"),
    example("lin", "src/counter.lin", original),
    p("先保留这个有缺陷的实现。规约独立保存在 `.lins` 中，平常的 `lin build` 和 `lin test` 不要求项目编写规约。",
      "Keep this faulty implementation for now. Specifications live in separate `.lins` files. Projects can use `lin build` and `lin test` without writing any specifications."),
    related(null, "appendix-c-1")),

  page("l1", "L1 · 签名与策略", "L1 · Signatures and policies",
    "在运行代码前，核对规约与实现的声明，检查允许使用的能力。",
    "Check the declarations and permitted capabilities before running any code.",
    heading("lock", "检查声明并锁定基线", "Check declarations and lock the baseline"),
    example("bash", "CLI", commands.l1 + "\nlin spec lock"),
    p("`check` 核对声明和实现的签名，检查静态策略。可以在实现之前运行 `lin spec check --spec-only`。审查规约后用 `lock` 建立基线。此后只改 `.lin` 无需更新锁。",
      "`check` compares declarations with implementations and checks static policies. Run `lin spec check --spec-only` before implementing a function. Use `lock` to record a reviewed baseline. Changes to `.lin` alone do not require a new lock."),
    heading("policy", "限定副作用", "Restrict side effects"),
    p("以下是可选的模块级策略，独立于本例。`call` 限制调用，`import` 限制导入。`read` 和 `write` 约束对全局变量的访问。可在函数内用 `allow` 缩小限制范围。",
      "This optional module policy is separate from the example. `call` restricts calls, `import` restricts imports, and `read` and `write` constrain global access. A function can declare specific exceptions with `allow`."),
    example("lins", "policy", 'policy {\n    forbid unsafe, fs, net, process\n    forbid call("std.time.*"), write("*")\n}'),
    related(null, "appendix-c-2")),

  page("l2", "L2 · 样例与生成测试", "L2 · Examples and generated tests",
    "为关键输入指定预期结果，再按值域生成更多用例。把生成种子与测试结果一起保存。",
    "Specify the expected results for important inputs and generate more cases from a domain. Save the seed alongside the results.",
    heading("sampling", "检查生成的输入", "Inspect generated inputs"),
    example("bash", "CLI", commands.l2 + " --format json"),
    example("json", "results[0]", JSON.stringify(results.l2, null, 2)),
    p("这里的 `domain` 只从 0、1、254 中取样。32 个有效用例都通过了，输入有重复，255 从未出现。把 `examples { (255) => 255 }` 写进函数规约就能在 L2 捕捉到这个缺陷。为比较两级结果，下一步先保持原规约不变。",
      "The `domain` samples only 0, 1 and 254. All 32 valid cases passed, with repeated inputs and no 255. Adding `examples { (255) => 255 }` inside the function specification would catch the bug at L2. Leave the specification unchanged for the next comparison."),
    heading("predicates", "前提与状态", "Preconditions and state"),
    p("`requires` 定义合法输入，生成测试会过滤不满足它的值。显式样例必须满足前提。用 `invariant` 约束类型的有效状态。跨多次调用的行为可用 `machine` 描述初态、迁移和终态，详见附录 C.4。",
      "`requires` defines valid inputs. Generated cases are filtered by it. Explicit examples must satisfy it. Use `invariant` for valid states of a type. For behavior across calls, a `machine` describes initial states, transitions and terminal states. See Appendix C.4."),
    related("ex-contract", "appendix-c-3"),
    related(null, "appendix-c-4")),

  page("l3", "用有界验证找到反例", "Find a counterexample with L3",
    "从 0、1、254 中取样，32 次生成测试全部通过。用内置 SMT 求解器检查整个 U8 范围，会得到不同的结果。",
    "All 32 generated tests passed for inputs drawn from 0, 1 and 254. The built-in SMT solver checks the entire U8 range and finds a different result.",
    heading("rules", "明确递增规则", "State the increment rule"),
    p('输入小于 255 时，结果加一。到达 255 后，结果保持不变。项目配置见<a href="#lin-spec/start">第一份规约</a>。',
      'Increment inputs below 255. At 255, return 255. See <a href="#lin-spec/start">Write a specification</a> for project setup.'),
    example("lins", "src/counter.lins", specification),
    heading("reproduce", "重现反例", "Reproduce the counterexample"),
    p("初始实现直接返回 `x + 1`。运行命令后查看 `results` 中报告的级别、状态和反例。",
      "The original implementation returns `x + 1`. Check the level, status and counterexample reported in `results`."),
    example("bash", "CLI", commands.l3 + " --format json"),
    example("json", "SPEC009 · results[0].counterexample", JSON.stringify(results.failed.counterexample, null, 2)),
    p("命令以非零状态退出。L3 对实现做有界模型检验。它采用类型、不变量和 `requires` 限定输入。`domain` 只控制测试生成。本例没有排除 255，`U8` 的 255 加一回绕到 0，违反了 `y >= x`。",
      "The command exits with a nonzero status. L3 uses bounded model checking. The type, invariants and `requires` constrain its inputs. `domain` controls test generation only. Here 255 is allowed, and adding one wraps a `U8` to zero, violating `y >= x`."),
    heading("repair", "修复后复验", "Verify the fix"),
    p("只替换 `src/counter.lin` 中的实现，再运行同一条命令。此时结果为 `level: L3`、`status: proved`。证明适用于当前规约、模型和展开界限。",
      "Replace only the implementation in `src/counter.lin` and repeat the command. The result is now `level: L3` and `status: proved`. This proof is scoped to the specification, model and unwinding bounds."),
    example("lin", "src/counter.lin", corrected),
    p("下面的独立程序可直接运行。把 `x` 改成 254，对比两个实现。浏览器只执行这段程序，验证命令在本地运行。",
      "Run this standalone program and try 254 for `x`. The browser executes the Lin program. Run the verification commands locally."),
    example("lin", "compare.lin", compareCounter),
    p('若要把这次检查交给 AI 助手，参见<a href="#lin-spec/ci">MCP 请求</a>。',
      'See the <a href="#lin-spec/ci">MCP request</a> to have an assistant run this check.'),
    related(null, "appendix-c-6")),

  page("modes", "模式、界限与回退", "Modes, bounds and fallback",
    "一次验证可以同时包含多种级别。读取每一项的实际级别和结果，判断哪些性质已获证明。",
    "A verification run can contain results at different levels. Read each item’s actual level and status to identify what was proved.",
    heading("unwind", "控制函数的验证方式", "Control verification per function"),
    p("函数规约内可加入以下块。`unwind` 控制循环等结构的展开次数，默认 16。CLI 的 `--level l2` 跳过 L3。指定 `--level l3` 时，带前置或后置条件且没有 `verify` 块的函数采用 `auto`。",
      "Place this block inside a function specification. `unwind` bounds expansion of constructs such as loops and defaults to 16. The CLI’s `--level l2` skips L3. With `--level l3`, functions with preconditions or postconditions and no `verify` block use `auto`."),
    example("lins", "verify", "verify {\n    mode: auto\n    unwind: 16\n}"),
    table([["模式", "Mode"], ["遇到无法建模、展开不足或未知结果时", "Unsupported code, insufficient bounds or unknown results"]],
      ["`test`", ["直接运行 L2。", "Run L2 directly."]],
      ["`auto`", ["允许退回 L2。检查每项结果的 `level` 和 `status`。", "May fall back to L2. Read `level` and `status` per result."]],
      ["`prove`", ["必须取得证明。无法证明时报告失败。", "Require a proof. Failure to prove is an error."]]),
    heading("solver", "求解器与诊断", "Solver and diagnostics"),
    p("找到反例后验证失败。若前提互相矛盾、没有合法输入，检查 `SPEC006` 和 `inconclusive`。`--solver` 可覆盖 `[spec].solver`，默认 `builtin`。选用 `z3` 或 `cvc5` 需预先安装对应的命令行工具。",
      "A counterexample fails verification. If assumptions exclude all inputs, look for `SPEC006` and `inconclusive`. Use `--solver` to override `[spec].solver`. The default is `builtin`. The `z3` and `cvc5` options require the corresponding executables."),
    related(null, "appendix-b-4")),

  page("l4", "在 Lean 4 中完成证明", "Complete a proof in Lean 4",
    "L4 导出一个独立的 Lean 4 工程。先核对定理和实现，补全证明，再交给 Lean 检查。",
    "L4 exports a standalone Lean 4 project. Review the theorem and implementation, complete the proof and check it with Lean.",
    heading("export", "导出证明目标", "Export the proof goal"),
    example("bash", "CLI", commands.l4 + " --out lean"),
    p("在修复后的工程里运行导出命令。`exported` 表示文件已生成。打开 `lean/Counter.lean` 检查定义、类型和定理。下面略去了生成的注释。",
      "Export the corrected project. `exported` means the files were generated. Inspect the definition, types and theorem in `lean/Counter.lean`. Generated comments are omitted below."),
    example("lean", "Counter.lean", skeleton(true)),
    heading("proof", "补全证明", "Complete the proof"),
    p("`sorry` 是占位符，Lean 可带警告接受它。下面是手写的完整文件。按 `x = 255` 分情况，其他输入的位向量比较由 `bv_decide` 处理。把证明保存在版本控制下，再次导出时选用另一目录。",
      "Lean can accept the `sorry` placeholder with a warning. Here is the complete hand-written file. Split on `x = 255` and use `bv_decide` for the bit-vector comparison in the other case. Keep the proof under version control and export to a different directory next time."),
    example("lean", "Counter.lean", proof),
    heading("check", "构建并核对公理依赖", "Build and check dependencies"),
    example("bash", "Lean 4", "cd lean\nlake build\nlake env lean Counter.lean"),
    p("检查 `#print axioms Inc_spec` 的输出。若有 `sorryAx`，证明仍有缺口。L4 检查的是导出的 Lean 定义与命题，导出时遇到 `SPEC010` 应先查看不支持的构造。",
      "Read the output of `#print axioms Inc_spec`. A dependency on `sorryAx` indicates a gap. L4 concerns the exported Lean definition and statement. If export reports `SPEC010`, inspect the unsupported construct first."),
    related(null, "appendix-c-7")),

  page("ci", "在 AI 与 CI 中使用", "Use with AI and CI",
    "人审查规约，助手读取反例并修改实现。CI 复用相同的规约和工具链进行验证。",
    "Review the specification, let an assistant use the counterexample to repair the code, then verify in CI with the same specification and toolchain.",
    heading("mcp", "把反例交给 AI", "Give the counterexample to AI"),
    p('在包根目录启动 <a href="#ai-tools/mcp">`lin mcp`</a>。下面是一个 `tools/call` 的 `params` 对象。让助手读取反例、仅修改实现、再用相同参数验证。没有规约时也能查询接口、检查代码和运行测试。',
      'Start <a href="#ai-tools/mcp">`lin mcp`</a> in the package root. This is the `params` object for a `tools/call` request. Ask the assistant to read the counterexample, edit only the implementation and repeat the same request. API lookup, checks and tests work without specifications.'),
    example("json", "tools/call", JSON.stringify(verificationRequest, null, 2)),
    heading("review", "在 CI 中复验", "Check the change in CI"),
    p('把 `.lins`、配置和 `.lins.lock` 一起审查。CI 中保留已审查的锁，遇到 `SPEC008` 先看差异。记录目标、工具链版本、种子、求解器和展开界限。要求 L3 的函数可声明 `mode: prove`，并核对各项结果。详见<a href="#commands/spec">命令参数</a>与<a href="#ai-tools/controls">重放设置</a>。',
      'Review `.lins`, configuration and `.lins.lock` together. Keep the reviewed lock in CI and inspect differences on `SPEC008`. Record the target, toolchain version, seed, solver and bounds. For required L3 proofs, declare `mode: prove` and check individual results. See <a href="#commands/spec">CLI options</a> and <a href="#ai-tools/controls">replay settings</a>.'),
    related(null, "appendix-c-5"))
);

linSpec.paged = true;
