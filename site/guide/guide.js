import { resolveDocLinks, mountSite, icon, t, escapeHtml, highlightLin, highlightSpec } from "../site.js";
import { attachLinAutocomplete } from "../lin-autocomplete.js";
import { attachLspDiagnostics } from "../lin-lsp-client.js";
import {
  loadSymbols,
  analyzeSnippet,
  renderLinesHtml,
  wrapBareIdentifiers,
  getTokenContext,
  resolveSymbol,
  annotateTokens,
  openSymbolPopover,
  closeSymbolPopover,
  isPopoverOpenFor,
  attachCtrlInspect
} from "../lin-inspector.js";
import { chapters } from "./chapters.js";
import { classifyLinSnippet } from "./snippets.js";
import { optionId } from "./options.js";
import { revealLink, searchEntry, showResults } from "../document-nav.js";

const content = document.getElementById("guideContent");
const chapterNav = document.getElementById("chapterNav");
const chapterDrawer = document.getElementById("chapterDrawer");
const toc = document.getElementById("toc");
const search = document.getElementById("searchDialog");
const input = document.getElementById("searchInput");
const results = document.getElementById("searchResults");
let lang;
let current;
let currentPage;
let headings = [];
let index;
let selection = 0;

// Shared state per interactive Lin code card.
const cardStates = new WeakMap();
let activeRun = null;
let runnerWorker = null;

function annotateAllVisibleCards() {
  for (const card of content.querySelectorAll(".code-card[data-lang='lin']")) {
    const state = cardStates.get(card);
    const codeEl = card.querySelector("pre > code");
    if (state && codeEl) annotateTokens(codeEl, state.analysis);
  }
}

function mountLinCodeCard(card, src) {
  const codeEl = card.querySelector("pre > code");
  if (!codeEl) return;
  const analysis = analyzeSnippet(src);
  const existing = cardStates.get(card);
  const state = {
    diagnostics: existing?.diagnostics,
    originalSrc: existing?.originalSrc ?? src,
    currentSrc: src,
    analysis,
    editing: false,
    guideHash: existing?.guideHash ?? card.dataset.guideHash ?? "",
    title: existing?.title ?? card.dataset.title ?? ""
  };
  cardStates.set(card, state);
  codeEl.innerHTML = renderLinesHtml(src);
  wrapBareIdentifiers(codeEl);
  annotateTokens(codeEl, analysis);
}

function flashLine(card, lineNo) {
  const lineEl = card.querySelector(`.code-line[data-line="${lineNo}"]`);
  if (!lineEl) return;
  lineEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
  lineEl.classList.remove("is-flash");
  void lineEl.offsetWidth;
  lineEl.classList.add("is-flash");
  setTimeout(() => lineEl.classList.remove("is-flash"), 1600);
}

// Inline WASM runner for runnable Lin blocks.
function renderRunOutput(card, data, isBusy) {
  const outWrap = card.querySelector(".code-output");
  const statusEl = card.querySelector(".code-out-status");
  const metricsEl = card.querySelector(".code-out-metrics");
  const bodyEl = card.querySelector(".code-out-body");
  const runBtn = card.querySelector(".code-run-btn");
  if (!outWrap) return;

  outWrap.hidden = false;
  const { phase, stdout, exitCode, compileMs, runMs, error } = data;
  const failed = error != null || (phase === "done" && exitCode !== 0);
  const labels = {
    loading: t("加载编译器…", "Loading…"),
    compiling: t("编译中…", "Compiling…"),
    running: t("运行中…", "Running…"),
    done: t("已完成", "Done"),
    stopped: t("已停止", "Stopped")
  };
  const errors = {
    loading: t("加载失败", "Load failed"),
    compiling: t("编译失败", "Compile error"),
    running: t("运行异常", "Runtime error")
  };

  if (runBtn) {
    runBtn.innerHTML = isBusy
      ? `${icon("stop")}<span>${t("停止", "Stop")}</span>`
      : `${icon("play")}<span>${t("运行", "Run")}</span>`;
    runBtn.classList.toggle("is-running", isBusy);
  }
  statusEl.dataset.state = failed ? "error" : isBusy ? "busy" : phase;
  statusEl.textContent = error != null ? (errors[phase] || t("失败", "Error")) : failed ? `exit ${exitCode}` : (labels[phase] || phase);
  metricsEl.textContent = phase === "done"
    ? `exit ${exitCode} · ${t("编译", "compile")} ${compileMs} ms · ${t("运行", "run")} ${runMs} ms`
    : "";
  bodyEl.classList.toggle("is-error", failed);
  bodyEl.textContent = error ?? (stdout || (phase === "done" ? t("（无输出）", "(no output)") : ""));
}

function stopActiveRun() {
  if (!activeRun) return;
  const prevCard = activeRun;
  activeRun = null;
  runnerWorker?.terminate();
  runnerWorker = null;
  renderRunOutput(prevCard, { phase: "stopped" }, false);
}

function runCard(card) {
  const state = cardStates.get(card);
  if (!state) return;
  if (activeRun === card) {
    stopActiveRun();
    return;
  }
  if (activeRun) stopActiveRun();

  const source = state.currentSrc;
  if (!source.trim()) {
    renderRunOutput(card, { phase: "compiling", error: t("代码为空。", "Empty source.") }, false);
    return;
  }
  activeRun = card;
  renderRunOutput(card, { phase: "loading" }, true);
  try {
    runnerWorker ??= new Worker(new URL("../playground-worker.js", import.meta.url));
    runnerWorker.onmessage = ({ data }) => {
      if (activeRun !== card) return;
      if (data.error != null || data.phase === "done") {
        activeRun = null;
        renderRunOutput(card, data, false);
      } else {
        renderRunOutput(card, data, true);
      }
    };
    runnerWorker.onerror = event => {
      runnerWorker?.terminate();
      runnerWorker = null;
      if (activeRun === card) {
        activeRun = null;
        renderRunOutput(card, { phase: "loading", error: event.message || "Worker error" }, false);
      }
    };
    runnerWorker.postMessage({ source });
  } catch (err) {
    activeRun = null;
    renderRunOutput(card, { phase: "loading", error: err.message }, false);
  }
}

function syncInlineEditor(card) {
  const ta = card.querySelector(".code-editor");
  const hl = card.querySelector(".code-edit-highlight");
  const gutter = card.querySelector(".code-edit-gutter");
  if (!ta || !hl || !gutter) return;
  const src = ta.value;
  const lines = src.split("\n").length;
  gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join("\n");
  hl.innerHTML = highlightLin(src) + (src.endsWith("\n") ? " " : "");
  gutter.scrollTop = hl.scrollTop = ta.scrollTop;
  hl.scrollLeft = ta.scrollLeft;
}

function toggleEditCard(card) {
  const state = cardStates.get(card);
  if (!state) return;
  const pre = card.querySelector("pre");
  const editWrap = card.querySelector(".code-edit-wrap");
  const editStage = card.querySelector(".code-edit-stage");
  const editBtn = card.querySelector(".code-edit-btn");
  const textarea = editWrap?.querySelector("textarea");
  const hl = editWrap?.querySelector(".code-edit-highlight");
  if (!pre || !editWrap || !editStage || !textarea || !hl) return;

  closeSymbolPopover();
  state.editing = !state.editing;
  editBtn.setAttribute("aria-label", state.editing ? t("阅读", "Read") : t("编辑", "Edit"));
  if (state.editing) {
    textarea.value = state.currentSrc;
    const lineCount = state.currentSrc.split("\n").length;
    const targetHeight = Math.max(170, Math.min(460, Math.round(lineCount * 25.2 + 38)));
    editStage.style.height = `${targetHeight}px`;
    pre.hidden = true;
    editWrap.hidden = false;
    editBtn.innerHTML = `${icon("code")}<span>${t("阅读", "Read")}</span>`;
    editBtn.classList.add("is-active");
    attachLinAutocomplete(textarea);
    attachCtrlInspect(textarea, hl);
    state.diagnostics = attachLspDiagnostics(textarea, hl);
    syncInlineEditor(card);
    textarea.focus();
  } else {
    state.currentSrc = textarea.value;
    editWrap.hidden = true;
    pre.hidden = false;
    editBtn.innerHTML = `${icon("code")}<span>${t("编辑", "Edit")}</span>`;
    editBtn.classList.remove("is-active");
    mountLinCodeCard(card, state.currentSrc);
  }
}

function inline(text) {
  return escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>");
}

// Paragraphs, lists, callouts and tables contain authored HTML. Code is always plain source.
function renderBlock(block, id, guideHash) {
  if (block.related) {
    const { lesson, section } = block;
    const label = section.startsWith("appendix-")
      ? t("附录 ", "Appendix ") + section.slice("appendix-".length).replaceAll("-", ".").toUpperCase()
      : "§ " + section.replaceAll("-", ".");
    return `<nav class="guide-related" aria-label="${t("延伸阅读", "Further reading")}">
      ${lesson ? `<a href="../tour/index.html?lang=${lang}#${lesson}">${icon("play")}${t("在 Tour 中练习", "Try in the Tour")}</a>` : ""}
      <a href="../spec/index.html?v=dev&amp;lang=${lang}#sec-${section}">${icon("list")}${t("语言规范", "Specification")} ${escapeHtml(label)}</a>
    </nav>`;
  }
  if (block.p) return `<p>${block.p}</p>`;
  if (block.h3) return `<h3>${inline(block.h3)}</h3>`;
  if (block.callout) return `<div class="callout ${block.callout}">${block.html}</div>`;
  if (block.ul || block.ol) {
    const tag = block.ul ? "ul" : "ol";
    return `<${tag}>${block[tag].map(item => `<li>${item}</li>`).join("")}</${tag}>`;
  }
  if (block.table) {
    const [head, ...rows] = block.table;
    const table = `<div class="table-scroll" tabindex="0">
      <table>
        <thead><tr>${head.map(cell => `<th scope="col">${cell}</th>`).join("")}</tr></thead>
        <tbody>${rows.map(row => {
          const flag = block.options && optionId(row[0]);
          if (flag) {
            const id = `${guideHash}/${flag}`;
            return `<tr id="${id}"><td><a href="#${id}">${row[0]}</a></td><td>${row[1]}</td></tr>`;
          }
          return `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`;
        }).join("")}</tbody>
      </table>
    </div>`;
    if (!block.options) return table;
    return `<details class="command-options">
      <summary>${icon("down")}${t("查看参数", "Options")}<code>lin ${block.options}</code></summary>
      ${table}
    </details>`;
  }
  if (block.code) {
    const isLin = block.code === "lin";
    const runInfo = isLin ? classifyLinSnippet(block.src) : { runnable: false };
    const runnable = runInfo.runnable;
    const title = block.title || block.code;
    const format = isLin ? highlightLin : block.code === "lins" ? highlightSpec : escapeHtml;
    const source = format(block.src);
    return `<div class="code-card${runnable ? " is-runnable" : ""}" data-lang="${escapeHtml(block.code)}" data-title="${escapeHtml(title)}" data-guide-hash="${escapeHtml(guideHash)}" data-block-id="${id}">
      <div class="code-header">
        <div class="code-title-group">
          ${icon(block.code === "lins" ? "shield" : block.code === "bash" ? "terminal" : "code")}
          <span>${escapeHtml(title)}</span>
          ${isLin ? `<span class="code-inspect-hint" title="${t("点击代码中的符号可查看定义与文档", "Click symbols in code to inspect definitions")}">${t("可点击符号", "Inspectable")}</span>` : ""}
        </div>
        <div class="code-actions">
          ${runnable ? `<button type="button" class="code-run-btn">${icon("play")}<span>${t("运行", "Run")}</span></button>` : ""}
          ${runnable ? `<button type="button" class="code-edit-btn" aria-label="${t("编辑", "Edit")}">${icon("code")}<span>${t("编辑", "Edit")}</span></button>` : ""}
          ${runnable ? `<button type="button" class="code-pg-btn" aria-label="${t("在 Playground 打开", "Open in Playground")}" title="${t("在 Playground 打开", "Open in Playground")}">${icon("external")}<span>Playground</span></button>` : ""}
          ${isLin && !runnable ? `<span class="code-norun-pill" tabindex="0" role="note" data-tip="${escapeHtml(runInfo.tip)}">${icon(runInfo.icon)}<span>${escapeHtml(runInfo.tag)}</span></span>` : ""}
          <button type="button" data-copy-target="${id}">${icon("copy")}<span>${t("复制", "Copy")}</span></button>
        </div>
      </div>
      <pre tabindex="0"><code id="${id}">${source}</code></pre>
      ${runnable ? `<div class="code-edit-wrap" hidden>
        <div class="code-edit-stage">
          <div class="code-edit-gutter" aria-hidden="true"></div>
          <div class="code-edit-input">
            <pre class="code-edit-highlight" aria-hidden="true"></pre>
            <textarea class="code-editor" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" aria-label="${t("编辑示例代码", "Edit example code")}"></textarea>
          </div>
        </div>
        <div class="code-edit-bar">
          <span>${/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} + Enter ${t("运行", "run")} · Ctrl + Space ${t("补全", "complete")} · ${/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"} + ${t("点击查定义", "Click inspect")}</span>
          <button type="button" class="code-reset-btn">${icon("reset")}<span>${t("重置", "Reset")}</span></button>
        </div>
      </div>
      <div class="code-output" hidden>
        <div class="code-out-head">
          <span class="code-out-label">${icon("terminal")}${t("运行输出", "Output")}</span>
          <span class="code-out-status" data-state="ready"></span>
          <span class="code-out-metrics"></span>
          <button type="button" class="code-out-close" aria-label="${t("关闭输出", "Close output")}">${icon("close")}</button>
        </div>
        <pre class="code-out-body"></pre>
      </div>` : ""}
    </div>`;
  }
  return "";
}

function pager(chapter, page) {
  const pos = chapters.indexOf(chapter);
  const pages = chapter[lang].sections;
  const i = pages.indexOf(page);
  const neighbor = (offset, label) => {
    const sibling = page && pages[i + offset];
    const other = chapters[pos + offset];
    if (!sibling && !other) return "";
    const path = sibling ? chapter.id + "/" + sibling.id : other.id;
    const title = sibling ? sibling.h : other[lang].title;
    return `<a href="#${path}"><span>${label}</span>${inline(title)}</a>`;
  };
  const prev = neighbor(-1, t(page ? "← 上一节" : "← 上一章", "← Previous"));
  const next = neighbor(1, t(page ? "下一节 →" : "下一章 →", "Next →"));
  return `<div class="pager">
    ${prev}
    ${next || `<a href="../docs/index.html"><span>${t("API 文档", "API Docs")} →</span>core &amp; std</a>`}
  </div>`;
}

const groups = {
  "getting-started": ["入门与语言", "Language"],
  libraries: ["库与运行时", "Libraries and runtime"],
  "cli-packages": ["项目与构建", "Projects and builds"],
  tooling: ["开发工具", "Developer tools"],
  "lin-spec": ["验证与协作", "Verification and AI"],
  commands: ["参考", "Reference"]
};

function pageLabel(page) {
  if (page.id === "l3") return t("L3 · 有界验证与反例", "L3 · Counterexamples");
  if (page.id === "l4") return t("L4 · 导出 Lean 4", "L4 · Lean 4 export");
  return inline(page.h);
}

function chapterList(chapter, page) {
  return chapters.map(c => {
    const group = groups[c.id];
    const subpages = c === chapter && page ? c[lang].sections.map(s =>
      `<li><a href="#${c.id}/${s.id}" ${s === page ? 'aria-current="page"' : ""}>
        ${pageLabel(s)}
      </a></li>`).join("") : "";
    return `<li>
      ${group ? `<h3 class="chapter-group">${t(...group)}</h3>` : ""}
      <a href="#${c.id}" ${c === chapter && !page ? 'aria-current="page"' : ""}>
        <span>${c.num}</span>${escapeHtml(c[lang].title)}
      </a>
      ${subpages ? `<ol class="chapter-pages">${subpages}</ol>` : ""}
    </li>`;
  }).join("");
}

// Short topics in a long walkthrough have their own URLs. Their subheadings
// become the right-hand table of contents, just like sections in a chapter.
function articleSections(page) {
  const sections = [];
  for (const block of page.blocks) {
    if (block.id && block.h3) {
      sections.push({ id: page.id + "/" + block.id, h: block.h3, blocks: [] });
    } else {
      sections.at(-1).blocks.push(block);
    }
  }
  return sections;
}

function quickLinks() {
  return `<nav class="guide-start" aria-label="${t("常用入口", "Quick links")}">
    <a href="../tour/index.html?lang=${lang}">${icon("play")}${t("互动教程", "Tour")}</a>
    <a href="#getting-started/install">${t("安装", "Install")}</a>
    <a href="#language-basics">${t("语言基础", "Language basics")}</a>
    <a href="#lin-spec/start">Lin Spec</a>
    <a href="#projects/manifest">${t("项目配置", "Project setup")}</a>
    <a href="#cli-packages/cli-overview">${t("按任务查命令", "Find a command")}</a>
  </nav>`;
}

function renderChapter(chapter, page) {
  closeSymbolPopover();
  if (activeRun) stopActiveRun();
  for (const card of content.querySelectorAll(".code-card")) cardStates.get(card)?.diagnostics?.dispose();
  current = chapter;
  currentPage = page;
  const data = chapter[lang];
  const sections = page ? articleSections(page) : data.sections;
  const title = page ? page.h : data.title;
  const lead = page ? page.lead : data.lead;
  const path = chapter.id + (page ? "/" + page.id : "");
  document.title = title + t(" · Lin 使用手册", " · Lin Handbook");
  document.querySelector(".footer-brand").hash = path;
  document.getElementById("chapters").innerHTML = chapterList(chapter, page);
  const active = chapterNav.querySelector("[aria-current]");
  if (page && chapterNav.clientHeight) {
    const rect = active.getBoundingClientRect();
    chapterNav.scrollTop += rect.top - chapterNav.getBoundingClientRect().top - chapterNav.clientHeight / 2;
  } else {
    revealLink(active, chapterNav);
  }

  const related = page?.blocks.find(block => block.related);
  const appendix = related ? "#sec-" + related.section : "";
  document.getElementById("guideReferences").innerHTML = `
    <a href="../spec/index.html?v=dev${appendix}">${t("查阅语言规范", "Language specification")}${icon("arrow")}</a>
    ${page || chapter.id === "ai-tools" ? `<a href="../lin-spec/index.html">Lin Spec ${icon("arrow")}</a>` : ""}
    <a href="../index.html#playground">Playground ${icon("arrow")}</a>`;
  const first = chapter === chapters[0];
  const sectionLinks = sections.map(section =>
    `<a href="#${chapter.id}/${section.id}">${inline(section.h)}</a>`
  ).join("");
  toc.innerHTML = sectionLinks;

  const linSources = new Map();
  content.innerHTML = `
    ${page ? `<nav class="reading-path" id="${path}" aria-label="${t("当前位置", "Breadcrumbs")}">
      <a href="#getting-started">${t("使用手册", "Handbook")}</a>${icon("next")}
      <a href="#${chapter.id}">Lin Spec</a>${icon("next")}
      <span>${page.id === "start" ? t("入门", "Start")
        : page.id === "modes" ? t("验证模式", "Modes") : page.id.toUpperCase()}</span>
    </nav>` : `<p id="${chapter.id}" class="eyebrow">${t(`第 ${chapter.num} 章`, `Chapter ${chapter.num}`)}${first ? " · " + escapeHtml(title) : ""}</p>`}
    <h1>${first ? t("Lin 使用手册", "Lin User Guide") : escapeHtml(title)}</h1>
    <p class="chapter-lead">${inline(lead)}</p>
    ${first ? quickLinks() : ""}
    <details class="inline-toc">
      <summary>${t("本页目录", "On this page")}${icon("down")}</summary>
      ${sectionLinks}
    </details>
    ${sections.map(section => `
      <section>
        <h2 id="${chapter.id}/${section.id}">${inline(section.h)}<a class="guide-anchor" href="#${chapter.id}/${section.id}" aria-label="${t("本节链接", "Link to section")}">#</a></h2>
        ${section.blocks.map((block, i) => {
          const blockId = `example-${section.id}-${i}`;
          if (block.code === "lin") linSources.set(blockId, block.src);
          return renderBlock(block, blockId, `${chapter.id}/${section.id}`);
        }).join("")}
      </section>`).join("")}
    ${pager(chapter, page)}`;
  headings = Array.from(content.querySelectorAll("h2"));

  for (const card of content.querySelectorAll(".code-card[data-lang='lin']")) {
    const src = linSources.get(card.dataset.blockId);
    if (src != null) mountLinCodeCard(card, src);
  }
  resolveDocLinks(content);
  loadSymbols(annotateAllVisibleCards);
}

// Event delegation for code card controls & preview symbol clicks.
content.addEventListener("click", event => {
  const runBtn = event.target.closest(".code-run-btn");
  if (runBtn) {
    const card = runBtn.closest(".code-card");
    const state = cardStates.get(card);
    if (state?.editing) {
      const ta = card.querySelector(".code-editor");
      if (ta) state.currentSrc = ta.value;
    }
    runCard(card);
    return;
  }

  const editBtn = event.target.closest(".code-edit-btn");
  if (editBtn) {
    toggleEditCard(editBtn.closest(".code-card"));
    return;
  }

  const resetBtn = event.target.closest(".code-reset-btn");
  if (resetBtn) {
    const card = resetBtn.closest(".code-card");
    const state = cardStates.get(card);
    const ta = card.querySelector(".code-editor");
    if (state && ta) {
      state.currentSrc = state.originalSrc;
      ta.value = state.originalSrc;
      ta.setSelectionRange(0, 0);
      ta.scrollTop = ta.scrollLeft = 0;
      syncInlineEditor(card);
      state.diagnostics?.clear();
      state.diagnostics?.syncNow();
      if (activeRun === card) stopActiveRun();
      const output = card.querySelector(".code-output");
      if (output) output.hidden = true;
      const codeEl = card.querySelector("pre > code");
      if (codeEl) codeEl.textContent = state.originalSrc;
    }
    return;
  }

  const pgBtn = event.target.closest(".code-pg-btn");
  if (pgBtn) {
    const card = pgBtn.closest(".code-card");
    const state = cardStates.get(card);
    if (state) {
      if (state.editing) {
        const ta = card.querySelector(".code-editor");
        if (ta) state.currentSrc = ta.value;
      }
      try {
        sessionStorage.setItem("lin-pg-handoff", JSON.stringify({
          title: state.title,
          code: state.currentSrc,
          guide: state.guideHash
        }));
      } catch { /* ignore */ }
      location.href = "../index.html#playground";
    }
    return;
  }

  const outClose = event.target.closest(".code-out-close");
  if (outClose) {
    const card = outClose.closest(".code-card");
    if (activeRun === card) stopActiveRun();
    card.querySelector(".code-output").hidden = true;
    return;
  }

  const tok = event.target.closest(".code-card[data-lang='lin'] pre code .sym-tok");
  if (tok) {
    if (window.getSelection?.().toString()) return;
    const card = tok.closest(".code-card");
    const state = cardStates.get(card);
    if (!state) return;
    if (isPopoverOpenFor(tok)) {
      closeSymbolPopover();
      return;
    }
    const ctx = getTokenContext(tok);
    const resolved = resolveSymbol(ctx, state.analysis);
    if (resolved) {
      openSymbolPopover(tok, resolved, { onJumpLine: ln => flashLine(card, ln) });
    }
  }
});

content.addEventListener("input", event => {
  const ta = event.target.closest(".code-editor");
  if (!ta) return;
  const card = ta.closest(".code-card");
  const state = cardStates.get(card);
  if (!state) return;
  state.currentSrc = ta.value;
  if (activeRun === card) stopActiveRun();
  const output = card.querySelector('.code-output');
  if (output) output.hidden = true;
  syncInlineEditor(card);
  const codeEl = card.querySelector("pre > code");
  if (codeEl) codeEl.textContent = ta.value;
});

content.addEventListener("scroll", event => {
  const ta = event.target;
  if (!ta || !ta.classList?.contains("code-editor")) return;
  const card = ta.closest(".code-card");
  const hl = card?.querySelector(".code-edit-highlight");
  const gutter = card?.querySelector(".code-edit-gutter");
  if (gutter) gutter.scrollTop = ta.scrollTop;
  if (hl) {
    hl.scrollTop = ta.scrollTop;
    hl.scrollLeft = ta.scrollLeft;
  }
}, true);

content.addEventListener("keydown", event => {
  const ta = event.target.closest(".code-editor");
  if (!ta) return;
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    runCard(ta.closest(".code-card"));
  }
});

// Floating tooltip for non-runnable reason pills (never clipped by card borders).
const reasonTip = document.createElement("div");
reasonTip.className = "lin-reason-tip";
reasonTip.setAttribute("role", "tooltip");
reasonTip.hidden = true;
document.body.append(reasonTip);
let activeTipAnchor = null;

function showReasonTip(pill) {
  const text = pill?.dataset.tip;
  if (!text) return;
  activeTipAnchor = pill;
  reasonTip.textContent = text;
  reasonTip.style.left = "0px";
  reasonTip.style.top = "0px";
  reasonTip.hidden = false;
  const r = pill.getBoundingClientRect();
  const tr = reasonTip.getBoundingClientRect();
  const pad = 10;
  let left = r.right + window.scrollX - tr.width;
  left = Math.max(window.scrollX + pad, Math.min(left, window.scrollX + window.innerWidth - tr.width - pad));
  let top = r.top + window.scrollY - tr.height - 8;
  if (top < window.scrollY + pad) top = r.bottom + window.scrollY + 8;
  reasonTip.style.left = `${Math.round(left)}px`;
  reasonTip.style.top = `${Math.round(top)}px`;
}

function hideReasonTip() {
  reasonTip.hidden = true;
  activeTipAnchor = null;
}

content.addEventListener("pointerenter", event => {
  const pill = event.target.closest?.(".code-norun-pill");
  if (pill) showReasonTip(pill);
}, true);
content.addEventListener("pointerleave", event => {
  const pill = event.target.closest?.(".code-norun-pill");
  if (pill && activeTipAnchor === pill) hideReasonTip();
}, true);
content.addEventListener("focusin", event => {
  const pill = event.target.closest?.(".code-norun-pill");
  if (pill) showReasonTip(pill);
});
content.addEventListener("focusout", event => {
  const pill = event.target.closest?.(".code-norun-pill");
  if (pill && activeTipAnchor === pill) hideReasonTip();
});
document.addEventListener("scroll", () => { if (activeTipAnchor) hideReasonTip(); }, { passive: true });
document.addEventListener("click", event => {
  if (!reasonTip.hidden && !event.target.closest(".code-norun-pill")) hideReasonTip();
});

function markSection() {
  if (!toc.offsetWidth) return;
  const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
  const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
  const active = end && window.scrollY > 0 ? headings.length - 1
    : headings.findLastIndex(heading => heading.getBoundingClientRect().top <= top + 32);
  const link = toc.children[Math.max(0, active)];
  if (!link || link.hasAttribute("aria-current")) return;
  toc.querySelector("[aria-current]")?.removeAttribute("aria-current");
  link.setAttribute("aria-current", "location");
  revealLink(link, toc.parentElement, toc.previousElementSibling.offsetHeight + 6);
}

function navigate() {
  closeSymbolPopover();
  const [chapterId, sectionId, option] = location.hash.slice(1).split("/");
  const chapter = chapters.find(c => c.id === chapterId) ?? chapters[0];
  const pages = chapter[lang].sections;
  const page = chapter.paged ? pages.find(s => s.id === sectionId) ?? pages[0] : null;
  if (current !== chapter || page !== currentPage) renderChapter(chapter, page);
  const target = sectionId && document.getElementById(`${chapter.id}/${sectionId}`);
  const row = target && option ? document.getElementById(`${target.id}/${option}`) : null;
  // On a chapter change the browser resolves :target before the table exists.
  content.querySelector(".command-options [data-active]")?.removeAttribute("data-active");
  if (row && !page) {
    row.closest("details").open = true;
    row.setAttribute("data-active", "");
  }
  if (target && (row || !page)) (row || target).scrollIntoView({ behavior: "instant" });
  else window.scrollTo({ top: 0, behavior: "instant" });
  markSection();
}

document.addEventListener("click", event => {
  const link = event.target.closest('a[href^="#"]');
  const details = link?.closest(".inline-toc");
  if (details) details.open = false;
  if (link && link.hash === location.hash && link.hash) navigate();
});
window.addEventListener("hashchange", navigate);
window.addEventListener("scroll", markSection, { passive: true });
window.addEventListener("resize", markSection);

// Reuse the chapter list in a native modal on small screens.
document.getElementById("chapterToggle").addEventListener("click", () => {
  chapterDrawer.append(chapterNav);
  chapterDrawer.showModal();
  chapterNav.querySelector("[aria-current]").scrollIntoView({ block: "nearest" });
});
chapterDrawer.addEventListener("close", () => document.querySelector(".guide-sidebar").append(chapterNav));
matchMedia("(max-width: 900px)").addEventListener("change", () => chapterDrawer.close());

for (const dialog of [chapterDrawer, search]) {
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target.closest("a")) {
      dialog.close();
    } else if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
  });
}

// Include both editions so a user can search for a concept in either language.
function buildIndex() {
  const plain = document.createElement("template");
  function sectionText(section) {
    const text = [section.lead || ""];
    for (const b of section.blocks) {
      if (b.code) text.push(b.title, b.src);
      else if (!b.related) {
        plain.innerHTML = b.p || b.h3 || b.html || b.ul?.join(" ") || b.ol?.join(" ") || b.table?.flat().join(" ") || "";
        text.push(plain.content.textContent);
      }
    }
    return text.join(" ");
  }
  return chapters.flatMap(chapter => {
    const data = chapter[lang];
    const other = chapter[lang === "zh" ? "en" : "zh"];
    const entries = [searchEntry({
      href: "#" + chapter.id, title: data.title, sub: data.lead, body: data.lead,
      aliases: other.title, chapter: true
    })];
    for (const [i, section] of data.sections.entries()) {
      const alt = other.sections[i];
      const flags = section.blocks.find(b => b.options);
      if (flags) {
        for (const [label, explanation] of flags.table.slice(1)) {
          const key = optionId(label);
          if (!key) continue;
          plain.innerHTML = label;
          const syntax = plain.content.textContent;
          plain.innerHTML = explanation;
          entries.push(searchEntry({
            href: `#${chapter.id}/${section.id}/${key}`,
            title: `${section.h} ${syntax}`,
            aliases: key, sub: plain.content.textContent, option: true
          }));
        }
      }
      entries.push(searchEntry({
        href: `#${chapter.id}/${section.id}`,
        title: section.h.replaceAll("`", ""),
        sub: `${chapter.num}  ${data.title}`,
        aliases: alt.h + " " + section.id,
        body: sectionText(section) + " " + sectionText(alt)
      }));
    }
    return entries;
  });
}

function selectResult(i) {
  const items = results.children;
  if (!items.length) return;
  items[selection]?.removeAttribute("aria-current");
  selection = (i + items.length) % items.length;
  const item = items[selection];
  item.setAttribute("aria-current", "true");
  item.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function findResults() {
  index ??= buildIndex();
  showResults(results, index, input.value);
  selectResult(0);
}

function openSearch() {
  closeSymbolPopover();
  search.showModal();
  input.select();
  findResults();
}
document.getElementById("searchToggle").addEventListener("click", openSearch);
input.addEventListener("input", findResults);
input.addEventListener("keydown", event => {
  if (event.isComposing || !results.children.length) return;
  if (event.key === "Enter") {
    event.preventDefault();
    results.children[selection].click();
  } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    selectResult(selection + (event.key === "ArrowUp" ? -1 : 1));
  }
});
document.addEventListener("keydown", event => {
  if (chapterDrawer.open || search.open || event.isComposing || event.altKey) return;
  if (event.target.closest("input, textarea, select")) return;
  const key = event.key.toLowerCase();
  if ((event.metaKey || event.ctrlKey) ? key === "k" : key === "/" || key === "s") {
    event.preventDefault();
    openSearch();
  }
});

mountSite("guide", language => {
  lang = language;
  current = null;
  index = null;
  input.placeholder = t("搜索章节、语法或命令", "Search chapters, syntax or commands");
  navigate();
});
