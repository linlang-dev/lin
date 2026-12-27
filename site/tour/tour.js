import { mountSite, icon, t, escapeHtml, highlightLin } from "../site.js";
import { attachLinAutocomplete } from "../lin-autocomplete.js";
import { attachCtrlInspect } from "../lin-inspector.js";
import { attachLspDiagnostics } from "../lin-lsp-client.js";
import { tracks, lessons } from "./lessons.js";

const shell = document.getElementById("tourShell");
const splitter = document.getElementById("tourSplitter");
const catalogBtn = document.getElementById("tourCatalogBtn");
const levelBadge = document.getElementById("tourLevelBadge");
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
const noRunPill = document.getElementById("tourNoRunPill");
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
const catalogSub = document.getElementById("tourCatalogSub");
const catalogList = document.getElementById("tourCatalogList");
const catalogClose = document.getElementById("tourCatalogClose");

const DRAFTS_KEY = "lin-tour-drafts";
const DONE_KEY = "lin-tour-done";

let currentIdx = 0;
let catalogFilter = "all";
let worker = null;
let busy = false;
let lspDiag = null;
let lastResult = { phase: "ready" };
let hintOpen = false;
let solutionShown = false;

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
const doneSet = new Set(readJson(DONE_KEY, []));

function currentLesson() {
  return lessons[currentIdx] || lessons[0];
}

function markDone(id) {
  if (doneSet.has(id)) return;
  doneSet.add(id);
  writeJson(DONE_KEY, [...doneSet]);
  updateProgress();
}

function updateProgress() {
  const trackable = lessons.filter(l => !l.milestone);
  const total = trackable.length;
  const done = trackable.filter(l => doneSet.has(l.id)).length;
  progressText.textContent = `${done} / ${total}`;
  progressFill.style.width = `${total ? Math.round((done / total) * 100) : 0}%`;
}

function updateStepCount() {
  const lesson = currentLesson();
  if (lesson.milestone) {
    stepCount.textContent = t(lesson.chapter.zh, lesson.chapter.en);
    return;
  }
  const pos = lessons.slice(0, currentIdx + 1).filter(l => !l.milestone).length;
  const total = lessons.filter(l => !l.milestone).length;
  stepCount.textContent = `${pos} / ${total}`;
}

function syncScroll() {
  gutter.scrollTop = highlight.scrollTop = editor.scrollTop;
  highlight.scrollLeft = editor.scrollLeft;
}

function saveDraft(lesson, code) {
  if (code === lesson.code) {
    delete drafts[lesson.id];
  } else {
    drafts[lesson.id] = { code, base: lesson.code };
  }
  writeJson(DRAFTS_KEY, drafts);
}

function getValidDraft(lesson) {
  const entry = drafts[lesson.id];
  if (entry && typeof entry === "object" && entry.base === lesson.code && typeof entry.code === "string") {
    return entry.code;
  }
  if (entry !== undefined) {
    delete drafts[lesson.id];
    writeJson(DRAFTS_KEY, drafts);
  }
  return null;
}

function updateDirtyBadge() {
  if (!dirtyBadgeEl) return;
  const lesson = currentLesson();
  const dirty = editor.value !== lesson.code;
  dirtyBadgeEl.hidden = !dirty;
  if (dirty) dirtyBadgeEl.textContent = t("已修改", "Modified");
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
  const isLocal = Boolean(lesson.localOnly);

  runBtn.hidden = isLocal;
  noRunPill.hidden = !isLocal;
  pgBtn.hidden = isLocal;
  if (isLocal) {
    noRunPill.innerHTML = `${icon("terminal")}<span>${escapeHtml(t(lesson.localReason.zh, lesson.localReason.en))}</span>`;
  }

  runBtn.innerHTML = busy
    ? `${icon("stop")}<span>${t("停止", "Stop")}</span>`
    : `${icon("play")}<span>${t("运行", "Run")}</span>`;
  runBtn.classList.toggle("stoppable", busy);

  const labels = {
    ready: isLocal ? t("本地运行示例", "Run locally") : t("就绪", "Ready"),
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

  const passedExercise = Boolean(lesson.exercise && phase === "done" && exitCode === 0 && error == null);
  passBanner.hidden = !passedExercise;
  if (passedExercise) {
    const hasNext = currentIdx < lessons.length - 1;
    passBanner.innerHTML = `<span>${t("✓ 练习通过！所有断言均已满足。", "✓ Exercise passed! All assertions succeeded.")}</span>${hasNext ? `<button type="button" id="tourBannerNext">${t("进入下一课 →", "Next lesson →")}</button>` : ""}`;
    document.getElementById("tourBannerNext")?.addEventListener("click", () => goTo(currentIdx + 1));
  }

  outputEl.classList.toggle("is-error", failed);
  outputEl.classList.toggle("is-idle", phase === "ready");
  if (isLocal && phase === "ready") {
    outputEl.textContent = t(
      "此课展示原生并发 / FFI / 裸机特性，请在本地终端用 `lin run` 或 `lin build` 体验。",
      "This lesson demonstrates native concurrency, FFI, or bare-metal features. Run locally with `lin run` or `lin build`."
    );
  } else {
    outputEl.textContent = error ?? (phase === "ready"
      ? t("点击「运行」或按 Ctrl+Enter 查看输出", "Click Run or press Ctrl+Enter to execute")
      : stdout || (phase === "done" ? t("（无输出）", "(no output)") : ""));
  }
}

function finish(data) {
  busy = false;
  lastResult = data;
  const lesson = currentLesson();
  if (data.phase === "done" && data.exitCode === 0 && data.error == null && !lesson.localOnly) {
    markDone(lesson.id);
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
  if (lesson.localOnly || lesson.milestone) return;
  if (busy) {
    stop();
    return;
  }
  if (!editor.value.trim()) {
    finish({ phase: "empty", error: t("请先输入 Lin 代码。", "Enter some Lin code first.") });
    return;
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
  const track = tracks[lesson.level];
  const isAdvanced = lesson.level === "advanced";
  const begItems = lessons.filter(l => l.level === "beginner" && !l.milestone);
  const advItems = lessons.filter(l => l.level === "advanced" && !l.milestone);
  const begDone = begItems.filter(l => doneSet.has(l.id)).length;
  const advDone = advItems.filter(l => doneSet.has(l.id)).length;
  const begTotal = begItems.length;
  const advTotal = advItems.length;
  const begPct = begTotal ? Math.round((begDone / begTotal) * 100) : 0;
  const advPct = advTotal ? Math.round((advDone / advTotal) * 100) : 0;
  const totalDone = begDone + advDone;
  const totalAll = begTotal + advTotal;
  const totalPct = totalAll ? Math.round((totalDone / totalAll) * 100) : 0;

  levelBadge.dataset.level = lesson.level;
  levelBadge.textContent = t(track.zh, track.en);

  const emblemSvg = isAdvanced
    ? `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`
    : `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>`;

  const statsHtml = isAdvanced
    ? `<div class="tour-ms-stat-rows">
        <div class="tour-ms-stat-row">
          <div class="tour-ms-stat-label"><span>${escapeHtml(t(tracks.beginner.zh, tracks.beginner.en))}</span><strong>${begDone} / ${begTotal} (${begPct}%)</strong></div>
          <div class="tour-ms-bar"><div class="tour-ms-bar-fill is-beginner" style="width:${begPct}%"></div></div>
        </div>
        <div class="tour-ms-stat-row">
          <div class="tour-ms-stat-label"><span>${escapeHtml(t(tracks.advanced.zh, tracks.advanced.en))}</span><strong>${advDone} / ${advTotal} (${advPct}%)</strong></div>
          <div class="tour-ms-bar"><div class="tour-ms-bar-fill is-advanced" style="width:${advPct}%"></div></div>
        </div>
      </div>
      <p class="tour-ms-stat-note">${totalDone === totalAll
        ? t("太棒了！你已完成全部可运行课程。", "Awesome! You completed every runnable lesson.")
        : t(`总计已完成 ${totalDone} / ${totalAll} 课（${totalPct}%），可随时从课程目录补完剩余课程。`, `${totalDone} / ${totalAll} lessons completed (${totalPct}%). Revisit any remaining lessons from the catalog anytime.`)}</p>`
    : `<div class="tour-ms-stat-row">
        <div class="tour-ms-stat-label"><span>${escapeHtml(t(tracks.beginner.zh, tracks.beginner.en))}</span><strong>${begDone} / ${begTotal} (${begPct}%)</strong></div>
        <div class="tour-ms-bar"><div class="tour-ms-bar-fill is-beginner" style="width:${begPct}%"></div></div>
      </div>
      <p class="tour-ms-stat-note">${begDone === begTotal
        ? t("初级篇全部课程已完成，状态满分！", "Every lesson in the Beginner track is complete!")
        : t("可随时从课程目录补完剩余课程，或直接进入高级篇。", "You can revisit any remaining lessons from the catalog anytime, or jump straight into Advanced.")}</p>`;

  const highlights = t(lesson.highlights.zh, lesson.highlights.en);
  const gridHtml = highlights.map(item =>
    `<div class="tour-milestone-item"><span class="tour-ms-check" aria-hidden="true">✓</span><span>${escapeHtml(item)}</span></div>`
  ).join("");

  const actionsHtml = isAdvanced
    ? `<a class="button primary" href="../index.html#playground">${t("打开 Playground 自由实验", "Open Playground")}</a>
       <a class="button secondary" href="../guide/index.html">${t("阅读语言手册", "Language Guide")}</a>
       <a class="button secondary" href="../docs/index.html">${t("浏览 API 文档", "API Docs")}</a>
       <a class="button secondary" href="../index.html#install">${t("安装本地 Lin CLI", "Install Lin CLI")}</a>`
    : `<button type="button" class="button primary" id="tourMsContinue">${t("继续挑战高级篇 →", "Continue to Advanced →")}</button>
       <a class="button secondary" href="../index.html#playground">${t("打开 Playground", "Open Playground")}</a>
       <button type="button" class="button secondary" id="tourMsCatalog">${t("查看课程目录", "Browse Lessons")}</button>`;

  bodyEl.innerHTML = `
    <div class="tour-milestone" data-level="${escapeHtml(lesson.level)}">
      <div class="tour-milestone-hero">
        <div class="tour-milestone-emblem">${emblemSvg}</div>
        <p class="tour-chapter-eyebrow is-center">${escapeHtml(t(lesson.chapter.zh, lesson.chapter.en))}</p>
        <h1>${escapeHtml(t(lesson.title.zh, lesson.title.en))}</h1>
        <p class="tour-milestone-sub">${escapeHtml(t(lesson.subtitle.zh, lesson.subtitle.en))}</p>
      </div>
      <div class="tour-milestone-stats">${statsHtml}</div>
      <div class="tour-milestone-section">
        <h2>${t("本阶段要点回顾", "What you covered")}</h2>
        <div class="tour-milestone-grid">${gridHtml}</div>
      </div>
      <div class="tour-milestone-actions">${actionsHtml}</div>
    </div>
  `;

  document.getElementById("tourMsContinue")?.addEventListener("click", () => goTo(currentIdx + 1));
  document.getElementById("tourMsCatalog")?.addEventListener("click", () => {
    renderCatalog();
    catalog.showModal();
  });
}

function renderLessonBody() {
  const lesson = currentLesson();
  if (lesson.milestone) {
    renderMilestoneBody(lesson);
    return;
  }
  const track = tracks[lesson.level];
  const isDone = doneSet.has(lesson.id);
  const title = t(lesson.title.zh, lesson.title.en);
  const chapter = t(lesson.chapter.zh, lesson.chapter.en);
  const body = t(lesson.body.zh, lesson.body.en);

  levelBadge.dataset.level = lesson.level;
  levelBadge.textContent = t(track.zh, track.en);

  const pills = [];
  if (lesson.exercise) pills.push(`<span class="tour-ex-pill">${t("动手练习", "Exercise")}</span>`);
  if (isDone) pills.push(`<span class="tour-done-pill">${t("✓ 已完成", "✓ Completed")}</span>`);

  let extra = "";
  if (lesson.tip) {
    const tipTitle = lesson.localOnly ? t("本地运行说明", "Local execution") : t("小提示", "Tip");
    const tipCls = lesson.localOnly ? "is-local" : "is-tip";
    extra += `<div class="tour-callout ${tipCls}"><span class="tour-callout-title">${tipTitle}</span>${t(lesson.tip.zh, lesson.tip.en)}</div>`;
  }
  if (lesson.exercise) {
    extra += `<div class="tour-ex-tools">
      ${lesson.hint ? `<button type="button" class="tour-helper-btn" id="tourHintToggle">${hintOpen ? t("隐藏提示", "Hide hint") : t("查看提示", "Show hint")}</button>` : ""}
      ${lesson.solution ? `<button type="button" class="tour-helper-btn" id="tourSolBtn">${solutionShown ? t("已填入参考答案", "Solution loaded") : t("填入参考答案", "Load solution")}</button>` : ""}
    </div>`;
    if (lesson.hint && hintOpen) {
      extra += `<div class="tour-hint-box">${t(lesson.hint.zh, lesson.hint.en)}</div>`;
    }
  }
  if (lesson.docs?.length) {
    const docLinks = lesson.docs.map(([label, path]) =>
      `<a href="../${escapeHtml(path)}" target="_blank" rel="noopener">${escapeHtml(label)} &nearr;</a>`
    ).join("");
    extra += `<div class="tour-doc-links"><span>${t("延伸阅读：", "See also:")}</span>${docLinks}</div>`;
  }

  bodyEl.innerHTML = `
    <p class="tour-chapter-eyebrow"><span>${escapeHtml(chapter)}</span>${pills.join("")}</p>
    <h1>${escapeHtml(title)}</h1>
    ${body}
    ${extra}
  `;

  document.getElementById("tourHintToggle")?.addEventListener("click", () => {
    hintOpen = !hintOpen;
    renderLessonBody();
  });
  document.getElementById("tourSolBtn")?.addEventListener("click", () => {
    if (!lesson.solution) return;
    editor.value = lesson.solution;
    saveDraft(lesson, lesson.solution);
    solutionShown = true;
    updateCode();
    updateCursor();
    renderLessonBody();
  });
}

function loadLesson(idx, pushHash = true) {
  if (busy) stop();
  currentIdx = Math.max(0, Math.min(idx, lessons.length - 1));
  hintOpen = false;
  solutionShown = false;
  const lesson = currentLesson();
  const isMilestone = Boolean(lesson.milestone);

  if (pushHash && location.hash !== `#${lesson.id}`) {
    history.replaceState(null, "", `#${lesson.id}`);
  }
  document.title = `${t(lesson.title.zh, lesson.title.en)} · ${t("Lin 互动教程", "Tour of Lin")}`;
  shell.classList.toggle("is-milestone", isMilestone);
  if (isMilestone && shell.classList.contains("is-fullscreen")) setFullscreen(false);
  if (!isMilestone) {
    fileNameEl.textContent = lesson.file || `${lesson.id}.lin`;
    const saved = getValidDraft(lesson);
    editor.value = saved !== null ? saved : lesson.code;
    editor.scrollTop = editor.scrollLeft = 0;
    updateCode();
    updateCursor();
    lspDiag?.syncNow();
  } else {
    lspDiag?.clear();
    if (dirtyBadgeEl) {
      dirtyBadgeEl.hidden = true;
    }
  }
  renderLessonBody();
  bodyEl.scrollTop = 0;

  prevBtn.disabled = currentIdx === 0;
  nextBtn.disabled = currentIdx === lessons.length - 1;
  updateStepCount();
  updateProgress();
  finish({ phase: "ready" });
}

function goTo(idx) {
  loadLesson(idx, true);
}

function renderCatalog() {
  const trackable = lessons.filter(l => !l.milestone);
  const begCount = trackable.filter(l => l.level === "beginner").length;
  const advCount = trackable.filter(l => l.level === "advanced").length;
  const doneCount = trackable.filter(l => doneSet.has(l.id)).length;
  catalogSub.textContent = t(
    `共 ${trackable.length} 课（初级 ${begCount} / 高级 ${advCount}）· 已完成 ${doneCount} 课`,
    `${trackable.length} lessons (${begCount} beginner / ${advCount} advanced) · ${doneCount} completed`
  );

  for (const tab of catalog.querySelectorAll(".tour-tab")) {
    tab.setAttribute("aria-selected", String(tab.dataset.filter === catalogFilter));
  }

  const levels = catalogFilter === "all" ? ["beginner", "advanced"] : [catalogFilter];
  const html = levels.map(level => {
    const tr = tracks[level];
    const items = lessons.filter(l => l.level === level);
    const chapters = [];
    for (const item of items) {
      const chKey = item.chapter.zh;
      let grp = chapters.find(g => g.key === chKey);
      if (!grp) {
        grp = { key: chKey, label: t(item.chapter.zh, item.chapter.en), items: [] };
        chapters.push(grp);
      }
      grp.items.push(item);
    }
    return `<section class="tour-track-group">
      <div class="tour-track-head">
        <h2>${escapeHtml(t(tr.zh, tr.en))}</h2>
        <p>${escapeHtml(t(tr.descZh, tr.descEn))}</p>
      </div>
      ${chapters.map(ch => `
        <div class="tour-chapter-block">
          <div class="tour-chapter-name">${escapeHtml(ch.label)}</div>
          <div class="tour-lesson-grid">
            ${ch.items.map(item => {
              const globalIdx = lessons.indexOf(item);
              const isCur = globalIdx === currentIdx;
              const isDone = doneSet.has(item.id);
              const numLabel = item.milestone ? "★" : String(lessons.slice(0, globalIdx + 1).filter(l => !l.milestone).length).padStart(2, "0");
              const mark = item.milestone
                ? `<span class="tour-item-mark is-milestone">${t("结业", "Finish")}</span>`
                : isDone
                  ? `<span class="tour-item-mark is-done">✓</span>`
                  : item.exercise
                    ? `<span class="tour-item-mark is-ex">${t("练习", "Ex")}</span>`
                    : item.localOnly
                      ? `<span class="tour-item-mark is-local">${t("本地", "CLI")}</span>`
                      : "";
              return `<button type="button" class="tour-lesson-item${isCur ? " is-current" : ""}${item.milestone ? " is-milestone" : ""}" data-idx="${globalIdx}">
                <span class="tour-item-num">${numLabel}</span>
                <span class="tour-item-title">${escapeHtml(t(item.title.zh, item.title.en))}</span>
                ${mark}
              </button>`;
            }).join("")}
          </div>
        </div>
      `).join("")}
    </section>`;
  }).join("");
  catalogList.innerHTML = html;
}

// Event bindings
catalogBtn.addEventListener("click", () => {
  renderCatalog();
  catalog.showModal();
});
catalogClose.addEventListener("click", () => catalog.close());
catalog.addEventListener("click", event => {
  if (event.target === catalog) {
    const r = catalog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
      catalog.close();
    }
    return;
  }
  const tab = event.target.closest(".tour-tab");
  if (tab) {
    catalogFilter = tab.dataset.filter;
    renderCatalog();
    return;
  }
  const item = event.target.closest(".tour-lesson-item");
  if (item) {
    catalog.close();
    goTo(Number(item.dataset.idx));
  }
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
nextBtn.addEventListener("click", () => goTo(currentIdx + 1));
runBtn.addEventListener("click", execute);

resetBtn.addEventListener("click", () => {
  const lesson = currentLesson();
  delete drafts[lesson.id];
  writeJson(DRAFTS_KEY, drafts);
  solutionShown = false;
  editor.value = lesson.code;
  updateCode();
  updateCursor();
  renderLessonBody();
  finish({ phase: "ready" });
});

pgBtn.addEventListener("click", () => {
  const lesson = currentLesson();
  try {
    sessionStorage.setItem("lin-pg-handoff", JSON.stringify({
      title: t(lesson.title.zh, lesson.title.en),
      code: editor.value,
      guide: "getting-started/hello-world"
    }));
  } catch { /* ignore */ }
  location.href = "../index.html#playground";
});

editor.addEventListener("input", () => {
  const lesson = currentLesson();
  saveDraft(lesson, editor.value);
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
  const idx = lessons.findIndex(l => l.id === id);
  if (idx >= 0 && idx !== currentIdx) loadLesson(idx, false);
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

const initId = location.hash.slice(1);
const initIdx = Math.max(0, lessons.findIndex(l => l.id === initId));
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
    updateStepCount();
    setFullscreen(shell.classList.contains("is-fullscreen"));
    lspDiag?.refreshLabels();
    renderLessonBody();
    renderResult();
  }
  if (catalog.open) renderCatalog();
});
