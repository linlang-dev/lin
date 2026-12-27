import { highlightLin, highlightSpec, icon, t } from "./site.js";
import { contract, original, corrected, verifyCommand, failed, passed } from "./contract-example.js";

function progressTask() {
  const steps = t(
    `请用 Lin 修复进度条函数。进度值不得小于 0 或大于 100，范围内的值应保持不变。

1. 确认 MCP 提供 lin_spec_verify。在空目录执行 lin init --lib progress，按下方内容创建两个文件。
2. 在 progress 目录运行 lin spec check 和 lin spec lock。此后只修改 src/progress.lin。
3. 对 progress 包调用 lin_spec_verify，seed 设为 42。根据返回的反例修复实现，保持契约和锁文件不变。
4. 用相同种子复验，再调用 lin_audit 和 lin_test。报告反例、修复前后的返回值、验证用例数和 lockedHashMatch。`,
    `Fix the progress function in Lin. Clamp the result to 0–100 and preserve values inside that range.

1. Confirm that lin_spec_verify is available over MCP. In an empty directory, run lin init --lib progress and create the two files below.
2. Run lin spec check and lin spec lock in progress. After that, edit only src/progress.lin.
3. Call lin_spec_verify on the progress package with seed 42. Fix the implementation using the returned counterexample. Keep the contract and lockfile intact.
4. Verify again with the same seed, then call lin_audit and lin_test. Report the failing input, both return values, the case counts and lockedHashMatch.`
  );
  return `${steps}

progress/src/progress.lins
\`\`\`lins
${contract}
\`\`\`

progress/src/progress.lin
\`\`\`lin
${original}
\`\`\``;
}

export function setupContractDemo() {
  const panel = document.querySelector(".spec-demo");
  const buttons = panel.querySelectorAll("[data-view]");
  const code = document.getElementById("demoCode");
  const cases = document.getElementById("demoCases");
  const result = document.getElementById("demoResult");
  const json = document.getElementById("demoJson");
  const file = document.getElementById("demoName");
  const caption = document.getElementById("demoCaption");
  const command = document.getElementById("demoCommand");
  const copyTask = document.getElementById("demoTaskCopy");

  let view = "contract";
  let fixed = false;
  let showReport = false;

  function render() {
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    }
    const task = view === "task";
    json.hidden = task;
    copyTask.hidden = !task;
    json.firstElementChild.hidden = showReport;
    json.lastElementChild.hidden = !showReport;
    json.setAttribute("aria-label", showReport ? t("返回源码", "Show source") :
      t("查看 MCP 返回的 JSON", "Show the JSON returned over MCP"));

    panel.classList.toggle("is-report", showReport);
    panel.classList.toggle("is-task", task);
    panel.classList.toggle("is-fixed", fixed && !task);
    cases.hidden = showReport || task || view === "contract";
    if (task) {
      caption.textContent = t("含契约和初始实现", "Includes both files");
      file.textContent = "prompt.md";
      code.textContent = progressTask();
      command.textContent = "lin mcp";
      result.textContent = t("粘贴到已接入 MCP 的助手中", "Paste into your MCP client");
    } else {
      renderVerification();
    }

    // Keep the full JSON copyable, with the counterexample or case count in view.
    const pre = code.parentElement;
    pre.scrollTop = showReport ? pre.scrollHeight : 0;
    pre.scrollLeft = 0;
  }

  function renderVerification() {
    const report = fixed ? passed : failed;
    const [samples, generated] = report.results;
    const example = failed.results[1].counterexample;
    const spec = view === "contract";
    const title = fixed ? t("修复后", "After") : t("修复前", "Before");
    command.textContent = verifyCommand;
    caption.textContent = title + t(" · 实测记录", " · Recorded");
    file.textContent = showReport ? "lin_spec_verify" : spec ? "progress.lins" : "progress.lin";
    if (showReport) {
      code.textContent = JSON.stringify(report, null, 2);
    } else {
      const highlighted = spec ? highlightSpec(contract) : highlightLin(fixed ? corrected : original);
      code.innerHTML = highlighted.split("\n").map((line, i) => {
        const change = !spec && (fixed ? i === 1 : i === 2);
        return `<span class="demo-line${change ? " changed" : ""}">${line}</span>`;
      }).join("\n");
    }
    cases.tBodies[0].innerHTML = [[42, 42, 42], [120, 100, 100],
      [example.args[0], 0, fixed ? 0 : example.actual]
    ].map(([input, expected, actual]) =>
      `<tr><td>Percent(${input})</td><td>${expected}</td><td>${actual}</td></tr>`
    ).join("");

    const status = fixed ? t("通过", "Passed") : generated.code;
    const summary = fixed
      ? t(`${samples.validCases} 个样例，${generated.validCases} 次生成测试`,
          `${samples.validCases} examples, ${generated.validCases} generated tests`)
      : `Percent(${example.args[0]}) → ${example.actual}`;
    result.innerHTML = icon(fixed ? "check" : "error") +
      `<span>${status} <span class="result-detail">${summary}</span></span>`;
  }

  for (const button of buttons) {
    button.addEventListener("click", () => {
      view = button.dataset.view;
      if (view === "before" || view === "after") fixed = view === "after";
      showReport = false;
      render();
    });
  }
  json.addEventListener("click", () => {
    showReport = !showReport;
    render();
  });
  return render;
}
