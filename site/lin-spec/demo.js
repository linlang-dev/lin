import { escapeHtml, highlightLin, highlightSpec, icon, t } from "../site.js";
import { commands, corrected, original, results, specification, verificationRequest } from "./counter.js";

// The examples show recorded results. Verification runs in the local Lin toolchain.
export function codePanel(container, { onFix } = {}) {
  const compact = Boolean(onFix);
  let file = compact ? "lin" : "lins";
  let fixed = false;
  let level = "l3";
  const tabs = [
    ["lin", "code", "counter.lin"],
    ["lins", "shield", "counter.lins"]
  ];
  if (compact) tabs.push(["mcp", "terminal", "MCP"]);

  container.innerHTML = `<div class="counter-files" role="group">
    ${tabs.map(([id, glyph, label]) => `<button type="button" data-file="${id}">${icon(glyph)}${label}</button>`).join("")}
    <button type="button" class="counter-copy" data-copy>${icon("copy")}</button>
  </div>
  <pre class="counter-source" tabindex="0"><code></code></pre>
  <div class="counter-cli">
    <div class="counter-command">${icon("terminal")}<code></code></div>
    ${compact ? `<button type="button" class="counter-fix"></button><output></output>` : ""}
  </div>`;
  const buttons = container.querySelectorAll("[data-file]");
  const copy = container.querySelector(".counter-copy");
  const code = container.querySelector(".counter-source code");
  const fix = container.querySelector(".counter-fix");

  function render() {
    container.classList.toggle("is-fixed", fixed);
    container.querySelector(".counter-files").setAttribute("aria-label", t("查看文件", "View file"));
    for (const button of buttons) button.setAttribute("aria-pressed", button.dataset.file === file);
    const source = file === "lin" ? fixed ? corrected : original
      : file === "lins" ? specification : JSON.stringify(verificationRequest, null, 2);
    const highlight = file === "lin" ? highlightLin : file === "lins" ? highlightSpec : escapeHtml;
    const focus = file === "lin" ? 2 : file === "lins" ? { l1: 3, l2: 4, l3: 6, l4: 5 }[level] : 0;
    code.innerHTML = highlight(source).split("\n").map((line, index) =>
      `<span class="counter-line${index + 1 === focus ? " marked" : ""}" data-no="${index + 1}">${line}</span>`
    ).join("\n");
    code.parentElement.scrollTo(0, 0);
    copy.dataset.copy = source;
    copy.title = t("复制代码", "Copy code");
    copy.setAttribute("aria-label", copy.title);
    container.querySelector(".counter-command code").textContent = compact
      ? verificationRequest.name + " · L3" : commands[level];
    if (!compact) return;
    const output = container.querySelector("output");
    const failure = results.failed;
    output.textContent = fixed
      ? `${results.proved.status}  Inc(255) → 255`
      : `${failure.code}  Inc(255) → ${failure.counterexample.actual}  ${t("预期", "expected")} 255`;
    fix.innerHTML = (fixed ? t("查看修复前", "Show original") : t("查看 AI 修复", "Show AI fix")) + icon("arrow");
    fix.setAttribute("aria-label", fixed ? t("查看原始实现", "Show original implementation")
      : t("查看 AI 修复示例与复验结果", "View the example AI fix and recorded verification"));
  }
  for (const button of buttons) {
    button.addEventListener("click", () => {
      file = button.dataset.file;
      render();
    });
  }
  fix?.addEventListener("click", () => {
    file = "lin";
    fixed = !fixed;
    render();
    onFix(fixed);
  });
  return (state = {}) => {
    level = state.level ?? level;
    file = state.file ?? file;
    fixed = state.fixed ?? fixed;
    render();
  };
}

export function setupAiDemo() {
  const demo = document.getElementById("counterDemo");
  const show = codePanel(demo, {
    onFix(fixed) {
      const link = document.querySelector(".ai-intro a[href*='lin-spec/']");
      if (link) link.search = fixed ? "?fixed=1" : "";
    }
  });
  return () => {
    demo.setAttribute("role", "group");
    demo.setAttribute("aria-label", t("计数器修复示例与实测结果", "Counter repair example and recorded results"));
    show();
  };
}
