import { mountSite, icon, t, escapeHtml, highlightLin } from "../site.js";
import { attachLinAutocomplete } from "../lin-autocomplete.js";
import { attachCtrlInspect } from "../lin-inspector.js";
import { attachLspDiagnostics } from "../lin-lsp-client.js";
import { lessons, curriculum, chapters } from "./lessons.js";
import { completedLessons, lessonDraft, lessonIndex, updateDraft } from "./progress.js";
import { setupCatalog } from "./catalog.js";

const shell = document.getElementById("tourShell");
const splitter = document.getElementById("tourSplitter");
const catalogBtn = document.getElementById("tourCatalogBtn");
const jumpToCode = document.getElementById("tourJumpToCode");
const workspace = document.getElementById("tourWorkspace");
const narrow = matchMedia("(max-width: 960px)");
const nextLabel = document.getElementById("tourNextLabel");
const progressText = document.getElementById("tourProgressText");
const progressFill = document.getElementById("tourProgressFill");
const bodyEl = document.getElementById("tourBody");
const prevBtn = document.getElementById("tourPrevBtn");
const nextBtn = document.getElementById("tourNextBtn");
const stepCount = document.getElementById("tourStepCount");

const fileNameEl = document.getElementById("tourFileName");
const dirtyBadgeEl = document.getElementById("tourDirtyBadge");
const resetBtn = document.getElementById("tourResetBtn");
const pgBtn = document.getElementById("tourPgBtn");
const expandBtn = document.getElementById("tourExpandBtn");
const runBtn = document.getElementById("tourRunBtn");
const gutter = document.getElementById("tourGutter");
const highlight = document.getElementById("tourHighlight");
const editor = document.getElementById("tourEditor");
const statusEl = document.getElementById("tourStatus");
const metricsEl = document.getElementById("tourMetrics");
const passBanner = document.getElementById("tourPassBanner");
const outputEl = document.getElementById("tourOutput");
const cursorEl = document.getElementById("tourCursor");
const diagStatusEl = document.getElementById("tourDiagStatus");
const hintKeysEl = document.getElementById("tourHintKeys");

const catalog = document.getElementById("tourCatalog");

const DRAFTS_KEY = "lin-tour-drafts";
const DONE_KEY = "lin-tour-done";

let currentIdx = 0;
let worker = null;
let busy = false;
let lspDiag = null;
let lastResult = { phase: "ready" };
let hintOpen = false;
let previewingSolution = false;

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* private browsing */ }
}

const drafts = readJson(DRAFTS_KEY, {});
const doneSet = completedLessons(readJson(DONE_KEY, []));

function currentLesson() {
  return lessons[currentIdx] || lessons[0];
}

function updateProgress() {
  const done = curriculum.filter(l => doneSet.has(l.id)).length;
  progressText.textContent = t(`已完成 ${done} 课`, `${done} completed`);
  progressFill.style.width = `${Math.round(done / curriculum.length * 100)}%`;
}

function updatePager() {
  const lesson = currentLesson();
  prevBtn.disabled = currentIdx === 0;
  stepCount.textContent = lesson.milestone
    ? t("概览", "Summary")
    : `${currentIdx + 1} / ${curriculum.length}`;
  if (lesson.milestone) nextLabel.textContent = t("回到开头", "First lesson");
  else if (lesson.exercise && !doneSet.has(lesson.id)) nextLabel.textContent = t("跳过练习", "Skip");
  else if (lessons[currentIdx + 1].milestone) nextLabel.textContent = t("课程概览", "Summary");
  else nextLabel.textContent = t("下一课", "Next");
}

function syncScroll() {
  gutter.scrollTop = highlight.scrollTop = editor.scrollTop;
  highlight.scrollLeft = editor.scrollLeft;
}

function saveDraft(lesson, code) {
  updateDraft(lesson, drafts, code);
  writeJson(DRAFTS_KEY, drafts);
}

function updateDirtyBadge() {
  if (!dirtyBadgeEl) return;
  const lesson = currentLesson();
  const dirty = !lesson.milestone && (previewingSolution || editor.value !== lesson.code);
  dirtyBadgeEl.hidden = !dirty;
  if (dirty) dirtyBadgeEl.textContent = previewingSolution ? t("答案预览", "Solution preview") : t("已修改", "Modified");
}

function updateCode() {
  const src = editor.value;
  const count = src.split("\n").length;
  gutter.textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
  highlight.innerHTML = highlightLin(src) + (src.endsWith("\n") ? " " : "");
  syncScroll();
  updateDirtyBadge();
}

function updateCursor() {
  const before = editor.value.slice(0, editor.selectionStart);
  const lines = before.split("\n");
  cursorEl.textContent = `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
}

function renderResult() {
  const lesson = currentLesson();
  if (lesson.milestone) {
    passBanner.hidden = true;
    return;
  }
  const { phase, stdout, exitCode, compileMs, runMs, error } = lastResult;
  const failed = error != null || (phase === "done" && exitCode !== 0);

  runBtn.innerHTML = busy
    ? `${icon("stop")}<span>${t("停止", "Stop")}</span>`
    : `${icon("play")}<span>${t("运行", "Run")}</span>`;
  runBtn.classList.toggle("stoppable", busy);

  const labels = {
    ready: t("就绪", "Ready"),
    loading: t("加载编译器", "Loading"),
    compiling: t("编译中", "Compiling"),
    running: t("运行中", "Running"),
    done: t("已完成", "Done"),
    stopped: t("已停止", "Stopped")
  };
  const errLabels = {
    empty: t("请输入代码", "Empty code"),
    loading: t("加载失败", "Load failed"),
    compiling: t("编译失败", "Compile error"),
    running: t("运行异常", "Runtime error")
  };

  statusEl.dataset.state = failed ? "error" : busy ? "busy" : phase;
  statusEl.textContent = error != null ? (errLabels[phase] || t("失败", "Error")) : failed ? `exit ${exitCode}` : labels[phase];

  metricsEl.textContent = phase === "done"
    ? `exit ${exitCode} · ${t("编译", "compile")} ${compileMs} ms · ${t("运行", "run")} ${runMs} ms`
    : "";

  if (lesson.exercise && phase === "done" && failed) statusEl.textContent = t("未通过", "Failed");
  const passedExercise = Boolean(lesson.exercise && phase === "done" && exitCode === 0 && error == null);
  passBanner.hidden = !passedExercise;
  if (passedExercise) {
    const next = lessons[currentIdx + 1].milestone ? t("课程概览", "Summary") : t("下一课", "Next lesson");
    const status = previewingSolution ? t("参考答案运行通过", "Solution passed") : t("练习通过", "Exercise passed");
    passBanner.innerHTML = `<span>✓ ${status}</span><button type="button" id="tourBannerNext">${previewingSolution ? solutionLabel() : next + " →"}</button>`;
    document.getElementById("tourBannerNext").addEventListener("click", () => {
      if (previewingSolution) document.getElementById("tourSolBtn").click();
      else goTo(currentIdx + 1);
    });
  }

  outputEl.classList.toggle("is-error", failed);
  outputEl.classList.toggle("is-idle", phase === "ready");
  outputEl.textContent = error ?? (phase === "ready"
    ? t("点击「运行」或按 Ctrl+Enter 查看输出", "Click Run or press Ctrl+Enter to execute")
    : stdout || (phase === "done" ? t("（无输出）", "(no output)") : ""));
}

function finish(data) {
  busy = false;
  lastResult = data;
  const lesson = currentLesson();
  const succeeded = data.phase === "done" && data.exitCode === 0 && data.error == null;
  if (succeeded && !previewingSolution && !doneSet.has(lesson.id)) {
    doneSet.add(lesson.id);
    writeJson(DONE_KEY, [...doneSet]);
    updateProgress();
    updatePager();
    renderLessonBody();
  }
  renderResult();
}

function stop() {
  worker?.terminate();
  worker = null;
  finish({ phase: "stopped" });
}

function execute() {
  const lesson = currentLesson();
  if (lesson.milestone) return;
  if (busy) {
    stop();
    return;
  }
  if (!editor.value.trim()) {
    finish({ phase: "empty", error: t("请先输入 Lin 代码。", "Enter some Lin code first.") });
    return;
  }
  if (narrow.matches) {
    document.getElementById("tourConsole").scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  busy = true;
  lastResult = { phase: "loading" };
  renderResult();
  try {
    worker ??= new Worker(new URL("../playground-worker.js", import.meta.url));
    worker.onmessage = ({ data }) => {
      if (data.error != null || data.phase === "done") finish(data);
      else {
        lastResult = data;
        renderResult();
      }
    };
    worker.onerror = event => {
      worker?.terminate();
      worker = null;
      finish({ phase: "loading", error: event.message || "Worker error" });
    };
    worker.postMessage({ source: editor.value });
  } catch (err) {
    finish({ phase: "loading", error: err.message });
  }
}

function renderMilestoneBody(lesson) {
  const examples = curriculum.filter(l => !l.exercise);
  const exercises = curriculum.filter(l => l.exercise);
  const missing = examples.find(l => !doneSet.has(l.id));
  const optional = exercises.find(l => !doneSet.has(l.id));
  const title = t(lesson.title.zh, lesson.title.en);
  const stats = (items, label, kind) => {
    const done = items.filter(l => doneSet.has(l.id)).length;
    return `<div>
      <div class="tour-ms-stat-label"><span>${label}</span><strong>${done} / ${items.length}</strong></div>
      <div class="tour-ms-bar"><div class="tour-ms-bar-fill ${kind}" style="width:${100 * done / items.length}%"></div></div>
    </div>`;
  };
  const lang = t("zh", "en");
  const reading = [
    ["projects/layout", t("项目结构", "Project layout")],
    ["libraries/layers", t("标准库与 Grove", "Standard library and Grove")],
    ["concurrency/go-channels", t("通道", "Channels")],
    ["ai-tools/mcp", t("AI 工具", "AI tools")]
  ];
  bodyEl.innerHTML = `
    <div class="tour-milestone">
      <div class="tour-milestone-hero">
        <h1>${title}</h1>
      </div>
      <div class="tour-milestone-stats tour-ms-stat-rows">
        ${stats(examples, t("已运行示例", "Examples run"), "is-example")}
        ${stats(exercises, t("已通过选做练习", "Optional exercises passed"), "is-exercise")}
      </div>
      <div class="tour-milestone-section">
        <h2>${t("使用手册", "Language guide")}</h2>
        <div class="tour-milestone-grid">
          ${reading.map(([path, label]) => `<a class="tour-milestone-item" href="../guide/index.html?lang=${lang}#${path}">${label}${icon("next")}</a>`).join("")}
        </div>
      </div>
      <div class="tour-milestone-actions">
        <a class="button primary" href="../index.html?lang=${lang}#playground">${t("打开 Playground", "Open Playground")}</a>
        ${missing ? `<button type="button" class="button secondary" id="tourContinue">${t("继续示例", "Resume examples")}</button>` : ""}
        ${optional ? `<button type="button" class="button secondary" id="tourPractice">${t("未完成练习", "Resume exercises")}</button>` : ""}
      </div>
    </div>`;
  document.getElementById("tourContinue")?.addEventListener("click", () => goTo(lessons.indexOf(missing)));
  document.getElementById("tourPractice")?.addEventListener("click", () => goTo(lessons.indexOf(optional)));
}

function inline(pair) {
  return escapeHtml(t(pair.zh, pair.en)).replace(/`([^`]+)`/g, "<code>$1</code>");
}

function solutionLabel() {
  return previewingSolution ? t("回到我的代码", "Back to my code") : t("查看参考答案", "View solution");
}

function renderLessonBody() {
  const lesson = currentLesson();
  if (lesson.milestone) {
    renderMilestoneBody(lesson);
    return;
  }
  const chapterNum = chapters.indexOf(lesson.chapter) + 1;
  const chapter = t(lesson.chapter.zh, lesson.chapter.en);
  const done = doneSet.has(lesson.id);
  const { older } = lessonDraft(lesson, drafts);
  const reading = lesson.docs.map(([zh, path, en]) => {
    const url = new URL("../" + path, document.baseURI);
    url.searchParams.set("lang", t("zh", "en"));
    return `<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener">${escapeHtml(t(zh, en || zh))} ↗</a>`;
  }).join("");

  bodyEl.innerHTML = `
    <div class="tour-chapter-eyebrow">
      <span>${t(`第 ${chapterNum} 章`, `Chapter ${chapterNum}`)} · ${escapeHtml(chapter)}</span>
      ${lesson.exercise ? `<span class="tour-ex-pill">${t("选做练习", "Optional exercise")}</span>` : ""}
      ${done ? `<span class="tour-done-pill">${t("✓ 已完成", "✓ Completed")}</span>` : ""}
    </div>
    <h1>${escapeHtml(t(lesson.title.zh, lesson.title.en))}</h1>
    ${inline(lesson.body).split("\n").map(s => `<p>${s}</p>`).join("")}
    ${lesson.exercise
      ? `<div class="tour-ex-tools">
          <button type="button" class="tour-helper-btn" id="tourHintToggle" aria-expanded="${hintOpen}">${hintOpen ? t("隐藏提示", "Hide hint") : t("查看提示", "Show hint")}</button>
          <button type="button" class="tour-helper-btn" id="tourSolBtn">${solutionLabel()}</button>
        </div>
        ${hintOpen ? `<div class="tour-hint-box">${inline(lesson.hint)}</div>` : ""}`
      : ""}
    <div class="tour-doc-links"><span>${t("手册", "Guide")}</span>${reading}</div>
    ${older.map(({ id, text }, index) => `<details class="tour-previous">
      <summary>${t("查看旧版草稿", "View earlier draft")} · ${escapeHtml(id)}</summary>
      <pre id="tourPrevious${index}" tabindex="0">${escapeHtml(text)}</pre>
      <button type="button" class="tour-helper-btn" data-copy-target="tourPrevious${index}">${icon("copy")}${t("复制草稿", "Copy draft")}</button>
    </details>`).join("")}`;

  document.getElementById("tourHintToggle")?.addEventListener("click", () => {
    hintOpen = !hintOpen;
    renderLessonBody();
    document.getElementById("tourHintToggle").focus({ preventScroll: true });
  });
  document.getElementById("tourSolBtn")?.addEventListener("click", () => {
    previewingSolution = !previewingSolution;
    const source = previewingSolution ? lesson.solution : lessonDraft(lesson, drafts).code ?? lesson.code;
    replaceSource(source, false);
    document.getElementById("tourSolBtn").focus({ preventScroll: true });
  });
}

function loadLesson(idx, pushHash = true) {
  if (busy) stop();
  currentIdx = Math.max(0, Math.min(idx, lessons.length - 1));
  hintOpen = false;
  previewingSolution = false;
  const lesson = currentLesson();
  const isMilestone = Boolean(lesson.milestone);

  if ((pushHash || lesson.previousIds?.includes(location.hash.slice(1))) && location.hash !== `#${lesson.id}`) {
    history.replaceState(null, "", `#${lesson.id}`);
  }
  document.title = `${t(lesson.title.zh, lesson.title.en)} · ${t("Lin 互动教程", "Tour of Lin")}`;
  shell.classList.toggle("is-milestone", isMilestone);
  if (isMilestone && shell.classList.contains("is-fullscreen")) setFullscreen(false);
  if (!isMilestone) {
    fileNameEl.textContent = lesson.file || `${lesson.id}.lin`;
    editor.value = lessonDraft(lesson, drafts).code ?? lesson.code;
    editor.setSelectionRange(0, 0);
    editor.scrollTop = editor.scrollLeft = 0;
    updateCode();
    updateCursor();
    lspDiag?.clear();
    lspDiag?.syncNow();
  } else {
    lspDiag?.clear();
    if (dirtyBadgeEl) {
      dirtyBadgeEl.hidden = true;
    }
  }
  renderLessonBody();
  bodyEl.scrollTop = 0;

  updatePager();
  updateProgress();
  finish({ phase: "ready" });
}

function goTo(idx) {
  loadLesson(idx);
  if (narrow.matches) window.scrollTo({ top: 0, behavior: "instant" });
}

const openCatalog = setupCatalog(catalog, doneSet, currentLesson, goTo);
catalogBtn.addEventListener("click", openCatalog);
jumpToCode.addEventListener("click", () => {
  workspace.scrollIntoView({ block: "start", behavior: "instant" });
  runBtn.focus({ preventScroll: true });
});

function setFullscreen(on) {
  shell.classList.toggle("is-fullscreen", on);
  if (!expandBtn) return;
  expandBtn.setAttribute("aria-pressed", String(on));
  expandBtn.title = on ? t("退出全屏 (Esc)", "Exit fullscreen (Esc)") : t("全屏模式", "Toggle fullscreen");
  const path = expandBtn.querySelector("path");
  if (path) {
    path.setAttribute("d", on
      ? "M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"
      : "M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7");
  }
}

expandBtn?.addEventListener("click", () => {
  setFullscreen(!shell.classList.contains("is-fullscreen"));
});

prevBtn.addEventListener("click", () => goTo(currentIdx - 1));
nextBtn.addEventListener("click", () => goTo(currentLesson().milestone ? 0 : currentIdx + 1));
runBtn.addEventListener("click", execute);

// Setting textarea.value does not dispatch input. Keep diagnostics, drafts and
// the output for the previous run in sync when loading an answer or resetting.
function replaceSource(source, persist = true) {
  if (busy) stop();
  editor.value = source;
  editor.setSelectionRange(0, 0);
  editor.scrollTop = editor.scrollLeft = 0;
  if (persist) saveDraft(currentLesson(), source);
  updateCode();
  updateCursor();
  lspDiag?.clear();
  lspDiag?.syncNow();
  renderLessonBody();
  finish({ phase: "ready" });
}

resetBtn.addEventListener("click", () => {
  const lesson = currentLesson();
  replaceSource(previewingSolution ? lesson.solution : lesson.code, !previewingSolution);
});

pgBtn.addEventListener("click", () => {
  const lesson = currentLesson();
  try {
    sessionStorage.setItem("lin-pg-handoff", JSON.stringify({
      title: t(lesson.title.zh, lesson.title.en),
      code: editor.value,
      guide: lesson.docs?.find(([, path]) => path.startsWith("guide/"))?.[1].split("#")[1]
    }));
  } catch { /* ignore */ }
  location.href = `../index.html?lang=${t("zh", "en")}#playground`;
});

editor.addEventListener("input", () => {
  const lesson = currentLesson();
  if (busy) stop();
  if (!previewingSolution) saveDraft(lesson, editor.value);
  updateCode();
  updateCursor();
  if (!busy && lastResult.phase !== "ready") {
    lastResult = { phase: "ready" };
    renderResult();
  }
});
editor.addEventListener("scroll", syncScroll);
editor.addEventListener("click", updateCursor);
editor.addEventListener("keyup", updateCursor);
editor.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    execute();
  }
});

document.addEventListener("keydown", event => {
  if (catalog.open || event.isComposing) return;
  if (event.key === "Escape" && shell.classList.contains("is-fullscreen")) {
    event.preventDefault();
    setFullscreen(false);
    return;
  }
  if (event.altKey && event.key === "ArrowLeft" && currentIdx > 0) {
    event.preventDefault();
    goTo(currentIdx - 1);
  } else if (event.altKey && event.key === "ArrowRight" && currentIdx < lessons.length - 1) {
    event.preventDefault();
    goTo(currentIdx + 1);
  }
});

window.addEventListener("hashchange", () => {
  const id = location.hash.slice(1);
  const idx = lessonIndex(id);
  if (idx != null && (idx !== currentIdx || id !== currentLesson().id)) loadLesson(idx, false);
});

// Draggable vertical splitter
if (splitter && shell) {
  let dragging = false;
  function setSplit(pct) {
    shell.style.setProperty("--tour-split", `${Math.max(28, Math.min(62, pct)).toFixed(1)}%`);
  }
  splitter.addEventListener("pointerdown", event => {
    dragging = true;
    splitter.classList.add("is-dragging");
    splitter.setPointerCapture(event.pointerId);
  });
  splitter.addEventListener("pointermove", event => {
    if (!dragging) return;
    const rect = shell.getBoundingClientRect();
    setSplit(((event.clientX - rect.left) / rect.width) * 100);
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    splitter.classList.remove("is-dragging");
  };
  splitter.addEventListener("pointerup", end);
  splitter.addEventListener("pointercancel", end);
  splitter.addEventListener("dblclick", () => setSplit(43));
  splitter.addEventListener("keydown", event => {
    const cur = parseFloat(getComputedStyle(shell).getPropertyValue("--tour-split")) || 43;
    if (event.key === "ArrowLeft") { event.preventDefault(); setSplit(cur - 3); }
    else if (event.key === "ArrowRight") { event.preventDefault(); setSplit(cur + 3); }
  });
}

attachLinAutocomplete(editor);
attachCtrlInspect(editor, highlight);
lspDiag = attachLspDiagnostics(editor, highlight, { statusEl: diagStatusEl });

const initIdx = lessonIndex(location.hash.slice(1)) ?? 0;
let initialized = false;

mountSite("tour", () => {
  const mod = /Mac/.test(navigator.platform) ? "⌘" : "Ctrl";
  hintKeysEl.textContent = `${mod}+Enter ${t("运行", "run")} · Ctrl+Space ${t("补全", "complete")} · ${mod}+${t("点击查定义", "Click inspect")}`;
  for (const el of document.querySelectorAll("[data-en-title]")) {
    el.dataset.zhTitle ??= el.title;
    el.title = t(el.dataset.zhTitle, el.dataset.enTitle);
  }
  if (!initialized) {
    initialized = true;
    loadLesson(initIdx, false);
  } else {
    const lesson = currentLesson();
    document.title = `${t(lesson.title.zh, lesson.title.en)} · ${t("Lin 互动教程", "Tour of Lin")}`;
    updateDirtyBadge();
    updatePager();
    updateProgress();
    setFullscreen(shell.classList.contains("is-fullscreen"));
    lspDiag?.refreshLabels();
    renderLessonBody();
    renderResult();
  }
  if (catalog.open) openCatalog();
});
