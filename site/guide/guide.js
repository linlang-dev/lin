import { mountSite, icon, t, escapeHtml, highlightLin, highlightSpec } from "../site.js";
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

const content = document.getElementById("guideContent");
const chapterNav = document.getElementById("chapterNav");
const chapterDrawer = document.getElementById("chapterDrawer");
const toc = document.getElementById("toc");
const search = document.getElementById("searchDialog");
const input = document.getElementById("searchInput");
const results = document.getElementById("searchResults");
let lang;
let current;
let headings = [];
let index;
let selection = 0;

// Shared state per interactive Lin code card.
const cardStates = new WeakMap();
let activeRun = null;
let runnerWorker = null;

function classifyLinSnippet(src) {
  const impHost = src.match(/\bimport\s+std\.(fs|net|http|tls|os|process|hot|sync|runtime|sqlite|ffi)\b/);
  if (impHost) {
    const mod = impHost[1];
    if (mod === "fs") {
      return {
        runnable: false,
        icon: "terminal",
        tag: t("需本地文件系统", "Local FS"),
        tip: t("使用了 std.fs 文件系统 API，浏览器 WASM 沙箱无法访问本地文件，请用本地 lin run 运行。", "Uses std.fs filesystem APIs unavailable in the browser WASM sandbox. Run locally with lin run.")
      };
    }
    if (mod === "net" || mod === "http" || mod === "tls") {
      return {
        runnable: false,
        icon: "terminal",
        tag: t("需本地网络", "Local Network"),
        tip: t(`使用了 std.${mod} 网络 API，浏览器 WASM 沙箱不支持原生 Socket，请用本地 lin run 运行。`, `Uses std.${mod} networking APIs unavailable in browser WASM. Run locally with lin run.`)
      };
    }
    if (mod === "hot") {
      return {
        runnable: false,
        icon: "terminal",
        tag: t("需原生热更新", "Hot-Reload"),
        tip: t("热更新依赖本地原生进程与动态模块加载，请用本地 lin run 运行。", "Hot-reload requires native process and dynamic module loading. Run locally with lin run.")
      };
    }
    if (mod === "sync" || mod === "runtime") {
      return {
        runnable: false,
        icon: "terminal",
        tag: t("需多线程运行时", "Native Runtime"),
        tip: t(`使用了 std.${mod} 原生运行时能力，请用本地 lin run 运行。`, `Uses std.${mod} native runtime features. Run locally with lin run.`)
      };
    }
    return {
      runnable: false,
      icon: "terminal",
      tag: t("需本地系统能力", "Host OS API"),
      tip: t(`使用了 std.${mod} 宿主系统 API，浏览器 WASM 沙箱不支持，请用本地 lin run 运行。`, `Uses host OS APIs (std.${mod}) unavailable in browser WASM. Run locally with lin run.`)
    };
  }
  if (/@Test\b/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("单元测试", "Unit Test"),
      tip: t("这是 @Test 单元测试示例，请在本地终端使用 lin test 运行。", "Unit test example (@Test). Run locally with lin test.")
    };
  }
  if (/@Bench\b/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("性能基准", "Benchmark"),
      tip: t("这是 @Bench 性能基准示例，请在本地终端使用 lin bench 运行。", "Benchmark example (@Bench). Run locally with lin bench.")
    };
  }
  if (/@Extern\b|@file:Bare\b|@Export\b|\basm\s*[({]/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("底层 / FFI", "Low-level / FFI"),
      tip: t("包含裸机、内联汇编或 C FFI 声明，需使用本地 Lin 编译器构建运行。", "Uses bare-metal, inline assembly, or C FFI. Build and run locally with the Lin CLI.")
    };
  }
  if (/\bspawn\b|\bselect\s*\{/.test(src)) {
    return {
      runnable: false,
      icon: "terminal",
      tag: t("需并发运行时", "Concurrency"),
      tip: t("使用了 M:N 协程（spawn / select），浏览器单线程 WASM 沙箱暂不支持，请用本地 lin run 运行。", "Uses M:N concurrency (spawn / select) not available in single-threaded browser WASM. Run locally with lin run.")
    };
  }
  const impRe = /^\s*import\s+([A-Za-z_]\w*)\.([A-Za-z_][\w.]*)/gm;
  for (const m of src.matchAll(impRe)) {
    if (m[1] !== "std" && m[1] !== "core") {
      const pkg = `${m[1]}.${m[2]}`;
      return {
        runnable: false,
        icon: "terminal",
        tag: t("含外部依赖", "External Pkg"),
        tip: t(`依赖外部包 ${pkg}，需在本地项目中通过 lin.toml 拉取依赖后运行。`, `Depends on external package ${pkg}. Fetch dependencies locally via lin.toml to run.`)
      };
    }
  }
  if (!/\bfun\s+Main\s*\(/.test(src)) {
    return {
      runnable: false,
      icon: "code",
      tag: t("语法片段", "Snippet"),
      tip: t("仅展示局部语法或函数定义（无 Main() 入口），不可直接单独运行。", "Illustrative syntax snippet without a Main() entry point.")
    };
  }
  return { runnable: true };
}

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
    attachLspDiagnostics(textarea, hl);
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
  if (block.p) return `<p>${block.p}</p>`;
  if (block.h3) return `<h3>${inline(block.h3)}</h3>`;
  if (block.callout) return `<div class="callout ${block.callout}">${block.html}</div>`;
  if (block.ul || block.ol) {
    const tag = block.ul ? "ul" : "ol";
    return `<${tag}>${block[tag].map(item => `<li>${item}</li>`).join("")}</${tag}>`;
  }
  if (block.table) {
    const [head, ...rows] = block.table;
    return `<div class="table-scroll" tabindex="0">
      <table>
        <thead><tr>${head.map(cell => `<th scope="col">${cell}</th>`).join("")}</tr></thead>
        <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>`;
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
          <span>${escapeHtml(title)}</span>
          ${isLin ? `<span class="code-inspect-hint" title="${t("点击代码中的符号可查看定义与文档", "Click symbols in code to inspect definitions")}">${t("可点击符号", "Inspectable")}</span>` : ""}
        </div>
        <div class="code-actions">
          ${runnable ? `<button type="button" class="code-run-btn">${icon("play")}<span>${t("运行", "Run")}</span></button>` : ""}
          ${runnable ? `<button type="button" class="code-edit-btn">${icon("code")}<span>${t("编辑", "Edit")}</span></button>` : ""}
          ${runnable ? `<button type="button" class="code-pg-btn" title="${t("在 Playground 打开", "Open in Playground")}">${icon("external")}<span>Playground</span></button>` : ""}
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

function pager(pos) {
  const prev = chapters[pos - 1];
  const next = chapters[pos + 1];
  const link = (item, label) => `<a href="#${item.id}">
    <span>${label}</span>${escapeHtml(item[lang].title)}
  </a>`;
  return `<div class="pager">
    ${prev ? link(prev, t("← 上一章", "← Previous")) : ""}
    ${next ? link(next, t("下一章 →", "Next →"))
      : `<a href="../docs/index.html"><span>${t("API 文档", "API Docs")} →</span>core &amp; std</a>`}
  </div>`;
}

function renderChapter(chapter) {
  closeSymbolPopover();
  if (activeRun) stopActiveRun();
  current = chapter;
  const { title, lead, sections } = chapter[lang];
  document.title = title + t(" · Lin 使用手册", " · Lin Guide");
  document.querySelector(".footer-brand").hash = chapter.id;
  document.getElementById("chapters").innerHTML = chapters.map(c =>
    `<li><a href="#${c.id}" ${c === chapter ? 'aria-current="page"' : ""}>
      <span>${c.num}</span>${escapeHtml(c[lang].title)}
    </a></li>`
  ).join("");

  const sidebar = document.querySelector(".guide-sidebar");
  const activeLink = sidebar.querySelector("[aria-current]");
  if (activeLink && sidebar.clientHeight) {
    const bottom = activeLink.offsetTop + activeLink.offsetHeight;
    if (bottom > sidebar.scrollTop + sidebar.clientHeight) sidebar.scrollTop = bottom - sidebar.clientHeight + 12;
    else if (activeLink.offsetTop < sidebar.scrollTop) sidebar.scrollTop = activeLink.offsetTop - 12;
  }

  const sectionLinks = sections.map(section =>
    `<a href="#${chapter.id}/${section.id}">${inline(section.h)}</a>`
  ).join("");
  toc.innerHTML = sectionLinks;

  const linSources = new Map();
  content.innerHTML = `
    <p id="${chapter.id}" class="eyebrow">${t(`第 ${chapter.num} 章`, `Chapter ${chapter.num}`)}</p>
    <h1>${escapeHtml(title)}</h1>
    <p class="chapter-lead">${inline(lead)}</p>
    <details class="inline-toc">
      <summary>${t("本页目录", "On this page")}${icon("down")}</summary>
      ${sectionLinks}
    </details>
    ${sections.map(section => `
      <section>
        <h2 id="${chapter.id}/${section.id}">${inline(section.h)}</h2>
        ${section.blocks.map((block, i) => {
          const blockId = `example-${section.id}-${i}`;
          if (block.code === "lin") linSources.set(blockId, block.src);
          return renderBlock(block, blockId, `${chapter.id}/${section.id}`);
        }).join("")}
      </section>`).join("")}
    ${pager(chapters.indexOf(chapter))}`;
  headings = Array.from(content.querySelectorAll("h2"));

  for (const card of content.querySelectorAll(".code-card[data-lang='lin']")) {
    const src = linSources.get(card.dataset.blockId);
    if (src != null) mountLinCodeCard(card, src);
  }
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
      syncInlineEditor(card);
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
  const active = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= top + 32);
  const link = toc.children[Math.max(0, active)];
  if (link.hasAttribute("aria-current")) return;
  toc.querySelector("[aria-current]")?.removeAttribute("aria-current");
  link.setAttribute("aria-current", "location");
}

function navigate() {
  closeSymbolPopover();
  const [chapterId, sectionId] = location.hash.slice(1).split("/");
  const chapter = chapters.find(c => c.id === chapterId) ?? chapters[0];
  if (current !== chapter) renderChapter(chapter);
  const target = sectionId && document.getElementById(`${chapter.id}/${sectionId}`);
  if (target) target.scrollIntoView({ behavior: "instant" });
  else window.scrollTo({ top: 0, behavior: "instant" });
  markSection();
}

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

// Index a language only when the search is first opened. Keystrokes filter the prepared text.
function buildIndex() {
  return chapters.flatMap(chapter => {
    const data = chapter[lang];
    const title = `${chapter.num}  ${data.title}`;
    const entries = [{ href: "#" + chapter.id, title, sub: data.lead, chapter: true }];
    for (const section of data.sections) {
      entries.push({
        href: `#${chapter.id}/${section.id}`,
        title: section.h.replaceAll("`", ""),
        sub: title,
        body: section.blocks.map(b =>
          b.p || b.src || b.h3 || b.html || b.ul?.join(" ") || b.ol?.join(" ") || b.table?.flat().join(" ")
        ).join(" ")
      });
    }
    return entries.map(entry => ({
      ...entry,
      text: `${entry.title} ${entry.sub} ${entry.body || ""}`.toLowerCase()
    }));
  });
}

function selectResult(i) {
  const items = results.children;
  items[selection]?.removeAttribute("aria-current");
  selection = (i + items.length) % items.length;
  const item = items[selection];
  item.setAttribute("aria-current", "true");
  item.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function findResults() {
  index ??= buildIndex();
  const term = input.value.trim().toLowerCase();
  const matches = index.filter(entry => term ? entry.text.includes(term) : entry.chapter);
  results.innerHTML = matches.map(({ href, title, sub }) =>
    `<a href="${href}"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(sub)}</span></a>`
  ).join("");
  if (matches.length) selectResult(0);
  else results.textContent = t("没有匹配的章节", "No matching sections");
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
