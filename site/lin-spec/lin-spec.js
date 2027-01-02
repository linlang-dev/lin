import { icon, mountSite, t } from "../site.js";
import { results } from "./counter.js";
import { codePanel } from "./demo.js";
import { proof, refutation, skeleton } from "./lean.js";

const byId = id => document.getElementById(id);
const tabs = [...document.querySelectorAll('.level-list [role="tab"]')];
const versions = document.querySelectorAll("[data-fixed]");
const show = codePanel(byId("counterDemo"));
const leanFiles = byId("leanFiles");
const toggle = byId("switchExample");
const requestedLevel = () => tabs.find(tab => tab.id === location.hash.slice(1))?.id ?? "l3";
let level = requestedLevel();
let fixed = new URLSearchParams(location.search).get("fixed") === "1";
let checked = false;

function report() {
  if (level === "l1") return {
    title: t("签名一致", "Signatures match"),
    label: results.l1.status,
    summary: t("两版实现都接收 U8 并返回 U8。静态检查可以核对声明、策略与已有的规约锁。",
      "Both versions accept a U8 and return a U8. Static checks compare declarations, policies and any existing lock."),
    values: [[t("函数", "Function"), "Inc"], [t("参数", "Input"), "x: U8"], [t("返回类型", "Result"), "U8"]],
    note: t("L1 通过时，仍不知道 255 加一会返回什么。", "Passing L1 tells us nothing about the value returned for 255.")
  };
  if (level === "l2") return {
    title: t(`${results.l2.validCases} 个用例通过`, `${results.l2.validCases} cases passed`),
    label: results.l2.status,
    summary: t("domain 只抽取 0、1、254。即使生成 32 个用例，也没有一个输入是 255。",
      "The domain samples just 0, 1 and 254. None of the 32 generated cases exercise 255."),
    values: [["seed", results.l2.seed], [t("有效用例", "Valid cases"), results.l2.validCases], [t("候选输入", "Input choices"), 3]],
    note: t("把 255 加入显式样例也能测出原实现的问题。", "An explicit example with 255 would also catch the original bug.")
  };
  if (level === "l4") return {
    title: t("已导出定理", "Theorem exported"),
    label: results.l4.status,
    summary: t("Lin 生成 Lean 4 定义和定理骨架。by sorry 留下了待证明的命题。导出成功只表示文件已生成。",
      "Lin generates Lean 4 definitions and a theorem with a by sorry placeholder. Export confirms only that the files were generated."),
    values: [[t("文件", "File"), "Counter.lean"], [t("定理", "Theorem"), "Inc_spec"]],
    note: fixed
      ? t("补全证明后，Lean 检查通过。公理依赖中没有 sorryAx。", "Lean checked the completed proof. Its dependencies exclude sorryAx.")
      : t("原命题在 255 处不成立。可以在 Lean 里证明这个反例。", "The original claim fails at 255. Lean can check a refutation at that input.")
  };
  const failure = results.failed;
  return {
    title: fixed ? t("在模型内得证", "Proved in this model") : t("找到了反例", "Counterexample found"),
    label: fixed ? results.proved.status : failure.code,
    summary: fixed
      ? t("到达 255 时直接返回 x，其他输入加一。用相同的规约复验，内置 SMT 求解器证明了这两条后置条件。",
        "Return x at 255 and increment otherwise. With the specification unchanged, the built-in SMT solver proves both postconditions.")
      : t("domain 只规定 L2 如何取样。这里没有 requires，L3 检查整个 U8 范围，发现 255 加一会回绕到 0。",
        "The domain only controls L2 sampling. With no requires clause, L3 checks the full U8 range and finds that 255 + 1 wraps to 0."),
    values: [[t("输入 x", "Input x"), 255], [t("实际 y", "Actual y"), fixed ? 255 : failure.counterexample.actual], [t("预期 y", "Expected y"), 255]],
    note: fixed
      ? t("只改了 counter.lin，规约和锁文件保持不变。", "Only counter.lin changed. The specification and lock stayed intact.")
      : t("把反例交给 AI，只改 counter.lin，再用原规约复验。", "Give the counterexample to AI. Change only counter.lin and check it again.")
  };
}

function renderLean() {
  byId("leanTitle").textContent = fixed ? t("从导出骨架到完整证明", "From export to proof") : t("用 Lean 4 检查反例", "Check the counterexample in Lean 4");
  byId("leanNote").textContent = t("导出文件省略了注释。切换到手写文件，查看交给 Lean 4 检查的完整代码。",
    "Generated comments are omitted. Switch to the handwritten file for the complete code checked with Lean 4.");
  byId("export").setAttribute("aria-pressed", !checked);
  byId("checked").setAttribute("aria-pressed", checked);
  byId("checked").textContent = fixed ? t("手写证明", "Proof") : t("手写反证", "Refutation");
  byId("leanSource").textContent = checked ? fixed ? proof : refutation : skeleton(fixed);
  byId("leanResult").textContent = checked
    ? t("Lean 4.14 检查通过，公理依赖为 ", "Checked by Lean 4.14. Axioms used: ")
      + (fixed ? "propext, Classical.choice, Lean.ofReduceBool, Quot.sound" : "propext")
    : t("占位符 sorry 会引入 sorryAx，不能视为已证明。", "The sorry placeholder introduces sorryAx. The proof remains incomplete.");
}

function render(file) {
  for (const tab of tabs) {
    const selected = tab.id === level;
    tab.setAttribute("aria-selected", selected);
    tab.tabIndex = selected ? 0 : -1;
    if (selected) byId("stage").setAttribute("aria-labelledby", tab.id);
  }
  for (const button of versions) button.setAttribute("aria-pressed", fixed === (button.dataset.fixed === "1"));
  const { title, label, summary, values, note } = report();
  const failed = level === "l3" && !fixed;
  const stage = byId("stage");
  stage.dataset.level = level;
  stage.classList.toggle("failed", failed);
  const symbols = [icon("arrow"), fixed ? "=" : "≠"];
  byId("outcome").innerHTML = `<h3>${title} <code>${label}</code></h3>
    <p>${summary}</p>
    <div class="outcome-values">${values.map(([name, value], index) =>
      `${level === "l3" && index ? `<span aria-hidden="true">${symbols[index - 1]}</span>` : ""}
      <dl><dt>${name}</dt><dd>${value}</dd></dl>`).join("")}</div>
    <p>${note}</p>`;
  byId("stepGuide").href = "../guide/index.html#lin-spec/" + level;
  toggle.innerHTML = (level === "l4" ? t("查看 Lean 文件", "View Lean files")
    : level === "l3" ? fixed ? t("查看原始实现", "Show original") : t("查看 AI 修复", "Show AI fix")
    : level === "l2" ? t("继续到 L3", "See L3") : t("继续到 L2", "See L2")) + icon("arrow");
  leanFiles.hidden = level !== "l4";
  if (!leanFiles.hidden) renderLean();
  show({ level, fixed, file });
}

function select(nextLevel, nextFixed, file) {
  level = nextLevel;
  fixed = nextFixed;
  const url = new URL(location.href);
  if (fixed) url.searchParams.set("fixed", "1");
  else url.searchParams.delete("fixed");
  url.hash = level;
  history.replaceState(null, "", url);
  render(file);
}

for (const tab of tabs) {
  tab.addEventListener("click", () => select(tab.id, fixed, "lins"));
  tab.addEventListener("keydown", event => {
    const i = tabs.indexOf(tab);
    const index = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (index == null) return;
    event.preventDefault();
    const next = tabs[(index + tabs.length) % tabs.length];
    next.focus();
    next.click();
  });
}
for (const button of versions) {
  button.addEventListener("click", () => select(level, button.dataset.fixed === "1", "lin"));
}
toggle.addEventListener("click", () => {
  if (level === "l4") {
    leanFiles.open = true;
    leanFiles.querySelector("summary").focus({ preventScroll: true });
    leanFiles.scrollIntoView({ block: "start" });
  } else if (level === "l3") {
    select(level, !fixed, "lin");
  } else {
    select(level === "l1" ? "l2" : "l3", fixed, "lins");
  }
});
for (const id of ["export", "checked"]) {
  byId(id).addEventListener("click", () => {
    checked = id === "checked";
    renderLean();
  });
}
window.addEventListener("hashchange", () => {
  level = requestedLevel();
  leanFiles.open = level === "l4";
  render(fixed ? "lin" : "lins");
});

leanFiles.open = level === "l4";
show({ file: fixed ? "lin" : "lins" });
mountSite("lin-spec", () => render());
