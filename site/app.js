import { mountSite, release, repo, installers, installCommandsFor, loadReleaseChannels, setupInstaller, t, icon, highlightLin } from "./site.js";
import { attachLinAutocomplete } from "./lin-autocomplete.js";
import { attachCtrlInspect } from "./lin-inspector.js";
import { attachLspDiagnostics, formatTextareaWithLsp } from "./lin-lsp-client.js";
import { renderProjects } from "./showcase/showcase.js";
import { setupAiDemo } from "./lin-spec/demo.js";
import { examples, variant } from "./examples.js";

function setupDownloads() {
  const installerCtrl = setupInstaller(document.getElementById("shell"), document.getElementById("installCmd"));

  // Keep the full command available on phones without squeezing it into the hero.
  const installer = document.querySelector(".installer");
  const hero = installer.parentElement;
  const channelBar = document.getElementById("releaseChannel");
  const compact = matchMedia("(max-width: 1080px)");
  function placeInstaller() {
    if (compact.matches) channelBar.after(installer);
    else hero.append(installer);
  }
  compact.addEventListener("change", placeInstaller);
  placeInstaller();

  const platforms = [
    ["Windows", "zip", ["x86_64", "aarch64"]],
    ["macOS", "tar.gz", ["aarch64"]],
    ["Linux", "tar.gz", ["x86_64", "aarch64", "riscv64", "loongarch64"]]
  ];

  function renderDownloadTarget(ver, isPre) {
    document.getElementById("releaseName").textContent = ver;
    document.getElementById("releaseStable").hidden = isPre;
    document.getElementById("releasePre").hidden = !isPre;
    const files = `${repo}/releases/download/${ver}`;
    const binary = suffix => `${files}/lin-${ver}-${suffix}`;
    document.getElementById("releaseNotes").href = `${repo}/releases/tag/${ver}`;
    document.getElementById("downloadVersion").textContent = `Lin ${ver}`;
    document.getElementById("vsix").href = binary("vscode.vsix");
    document.getElementById("checksums").href = `${files}/SHA256SUMS.txt`;
    document.getElementById("downloads").innerHTML = platforms.map(([os, format, architectures]) =>
      `<div class="download-row">
        <h3>${os} <small>.${format}</small></h3>
        <div>${architectures.map(arch => {
          const file = binary(`${os.toLowerCase()}-${arch}.${format}`);
          return `<a href="${file}" aria-label="${os} ${arch}">${arch}${icon("download")}</a>`;
        }).join("")}</div>
      </div>`
    ).join("");
    installerCtrl.setCommands(isPre ? installCommandsFor(ver) : installers);
  }

  const picker = document.getElementById("heroChannel");
  function applyStable(ver) {
    document.getElementById("stableVersion").textContent = "Lin " + ver;
    renderDownloadTarget(ver, false);
  }

  applyStable(release);
  loadReleaseChannels().then(info => {
    const stable = info.stable || release;
    const prerelease = info.prerelease;
    applyStable(stable);
    if (!prerelease || prerelease === stable) return;
    picker.hidden = channelBar.hidden = false;
    for (const el of document.querySelectorAll("[data-channel-ver]")) {
      el.textContent = el.dataset.channelVer === "prerelease" ? prerelease : stable;
    }
    const buttons = [...document.querySelectorAll("[data-channel]")];
    for (const btn of buttons) {
      btn.addEventListener("click", () => {
        const isPre = btn.dataset.channel === "prerelease";
        for (const b of buttons) b.setAttribute("aria-pressed", b.dataset.channel === btn.dataset.channel);
        renderDownloadTarget(isPre ? prerelease : stable, isPre);
        if (picker.contains(btn)) {
          picker.open = false;
          picker.querySelector("summary").focus();
        }
      });
    }
  });
}

const playgroundEl = document.querySelector(".playground");
const panes = document.getElementById("pgPanes");
const splitter = document.getElementById("pgSplitter");
const expandBtn = document.getElementById("pgExpandBtn");
const shareBtn = document.getElementById("pgShareBtn");
const embedBtn = document.getElementById("pgEmbedBtn");
const embedDialog = document.getElementById("pgEmbedDialog");
const embedClose = document.getElementById("pgEmbedClose");
const embedIframeEl = document.getElementById("pgEmbedIframe");
const embedWcEl = document.getElementById("pgEmbedWc");
const embedPreviewLink = document.getElementById("pgEmbedPreviewLink");
const diagStatusEl = document.getElementById("pgDiagStatus");
const cursorEl = document.getElementById("pgCursor");
const editor = document.getElementById("pgEditor");
const highlight = document.getElementById("pgHighlight");
const gutter = document.getElementById("pgGutter");
const output = document.getElementById("pgOutput");
const outputText = output.firstElementChild;
const status = document.getElementById("pgStatus");
const metrics = document.getElementById("pgMetrics");
const run = document.getElementById("pgRunBtn");
const runKey = /Mac/.test(navigator.platform) ? "⌘+Enter" : "Ctrl+Enter";
document.getElementById("pgRunKey").textContent = runKey;
const fmtBtn = document.getElementById("pgFmtBtn");

let worker;
let busy = false;
let result = { phase: "ready" };
let lspDiag = null;
const drafts = new Map();

function syncScroll() {
  gutter.scrollTop = highlight.scrollTop = editor.scrollTop;
  highlight.scrollLeft = editor.scrollLeft;
}

function updateCode() {
  const source = editor.value;
  const count = source.split("\n").length;
  gutter.textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
  highlight.innerHTML = highlightLin(source) + (source.endsWith("\n") ? " " : "");
  syncScroll();
}

function renderResult() {
  const { phase, stdout, exitCode, compileMs, runMs } = result;
  const error = phase === "empty" ? t("请先输入 Lin 代码。", "Enter some Lin code first.") : result.error;
  const failed = error != null || (phase === "done" && exitCode !== 0);
  const labels = {
    ready: t("就绪", "Ready"),
    loading: t("加载编译器", "Loading"),
    compiling: t("编译中", "Compiling"),
    running: t("运行中", "Running"),
    done: t("已完成", "Done"),
    stopped: t("已停止", "Stopped")
  };
  const errors = {
    empty: t("请输入代码", "Enter code first"),
    loading: t("加载失败", "Load failed"),
    compiling: t("编译失败", "Compile error"),
    running: t("运行异常", "Runtime error")
  };
  run.innerHTML = busy
    ? icon("stop") + t("停止", "Stop")
    : icon("play") + t("运行", "Run");
  run.title = busy ? t("停止", "Stop") : t("运行", "Run") + " (" + runKey + ")";
  run.classList.toggle("stoppable", busy);
  status.dataset.state = failed ? "error" : busy ? "busy" : phase;
  status.textContent = error != null ? errors[phase] : failed ? `exit ${exitCode}` : labels[phase];
  output.classList.toggle("is-error", failed);
  output.classList.toggle("is-idle", phase === "ready");
  outputText.textContent = error ?? (phase === "ready"
    ? t("点击「运行」查看结果", "Select Run to see the output")
    : stdout || (phase === "done" ? t("（无输出）", "(no output)") : ""));
  metrics.textContent = phase === "done"
    ? `${t("编译", "Compile")} ${compileMs} ms · ${t("运行", "run")} ${runMs} ms`
    : "";
}

function finish(data) {
  busy = false;
  result = data;
  renderResult();
}

function stop() {
  worker?.terminate();
  worker = null;
  finish({ phase: "stopped" });
}

function execute() {
  if (busy) return;
  if (!editor.value.trim()) {
    finish({ phase: "empty" });
    return;
  }
  busy = true;
  result = { phase: "loading" };
  renderResult();
  try {
    worker ??= new Worker(new URL("./playground-worker.js", import.meta.url));
    const current = worker;
    current.onmessage = ({ data }) => {
      if (worker !== current) return;
      if (data.error != null || data.phase === "done") finish(data);
      else {
        result = data;
        renderResult();
      }
    };
    current.onerror = event => {
      if (worker !== current) return;
      worker.terminate();
      worker = null;
      finish({ phase: "loading", error: event.message });
    };
    worker.postMessage({ source: editor.value });
  } catch (error) {
    finish({ phase: "loading", error: error.message });
  }
}

// Only bundled examples are allowed to run on first view. A shared URL,
// a handbook handoff and any edits require an explicit Run action.
function handoff() {
  let saved;
  try {
    const raw = sessionStorage.getItem("lin-pg-handoff");
    if (raw) {
      sessionStorage.removeItem("lin-pg-handoff");
      saved = JSON.parse(raw);
    }
  } catch { /* Storage can be disabled. */ }
  const shared = new URL(location.href).searchParams.get("code");
  if (!shared && typeof saved?.code !== "string") return null;
  return {
    id: shared ? "shared" : "guide", icon: "code", hint: "",
    name: shared ? ["分享的代码", "Shared code"] : ["手册示例", "Handbook example"],
    guide: shared ? "getting-started/hello-world" : saved.guide,
    description: [
      "可以在编辑器中修改代码，点击「运行」查看结果。",
      "Edit the code and choose Run to see the output."
    ],
    code: shared || saved.code
  };
}

const custom = handoff();
const allExamples = custom ? [custom, ...examples] : examples;
const requested = new URL(location.href).searchParams.get("example");
let active = custom || examples.find(ex => ex.id === requested) || examples[0];
const featured = examples.slice(0, 5);
const list = document.getElementById("pgExamples");
const select = document.getElementById("pgSelect");
const filename = document.getElementById("pgFilename");
let visible = false;

function exampleRow(ex) {
  const selected = ex === active;
  // Descriptions and trial labels contain only curated markup from examples.js.
  return `<div class="pg-chapter${selected ? " current" : ""}">
    <button type="button" data-example="${ex.id}" aria-pressed="${selected}">
      ${icon(ex.icon)}<span>${t(...ex.name)}</span><code>${ex.hint}</code>${icon("next")}
    </button>
    ${selected ? `<div class="pg-description">
      <p>${t(...ex.description)}</p>
      <div>
        ${ex.change ? '<button type="button" id="pgTry" class="text-link"></button>' : ""}
        <a class="text-link" href="guide/index.html#${encodeURI(ex.guide)}">${t("查阅手册", "Handbook")}${icon("arrow")}</a>
      </div>
    </div>` : ""}
  </div>`;
}

function updateTrial() {
  const button = document.getElementById("pgTry");
  if (!button) return;
  const original = editor.value === active.code;
  button.hidden = !original && editor.value !== variant(active);
  button.innerHTML = icon(original ? "edit" : "reset") + (original
    ? t(...active.change.label) : t("还原并运行", "Restore and run"));
}

function renderExamples() {
  filename.textContent = active.id + ".lin";
  select.replaceChildren(...allExamples.map(ex => new Option(t(...ex.name), ex.id, false, ex === active)));
  const extra = allExamples.filter(ex => !featured.includes(ex));
  const rows = featured.includes(active) ? featured : [active, ...featured];
  list.innerHTML = rows.map(exampleRow).join("") + `<details class="pg-more">
    <summary>${icon("grid")}${t("更多示例", "More examples")}${icon("down")}</summary>
    <div>${extra.map(ex => `<button type="button" data-example="${ex.id}" aria-pressed="${ex === active}">
      ${icon(ex.icon)}${t(...ex.name)}${ex === active ? icon("check") : ""}
    </button>`).join("")}</div>
  </details>`;
  updateTrial();
}

function loadExample() {
  if (busy) stop();
  editor.value = drafts.get(active) ?? active.code;
  editor.scrollTop = editor.scrollLeft = 0;
  editor.setSelectionRange(0, 0);
  updateCode();
  updateCursor();
  updateTrial();
  lspDiag?.syncNow();
  finish({ phase: "ready" });
}

function runExample() {
  if (visible && active !== custom && result.phase === "ready" &&
      (editor.value === active.code || editor.value === variant(active))) execute();
}

function selectExample(id) {
  const example = allExamples.find(ex => ex.id === id);
  if (!example) return;
  if (active !== example) {
    active = example;
    const url = new URL(location.href);
    if (active !== custom) {
      url.searchParams.delete("code");
      url.searchParams.set("example", active.id);
    } else {
      url.searchParams.delete("example");
      if (active.id === "shared") url.searchParams.set("code", active.code);
    }
    history.replaceState(null, "", url);
    renderExamples();
    loadExample();
    runExample();
  }
  list.querySelector(".pg-more").open = false;
}

select.addEventListener("change", () => selectExample(select.value));
list.addEventListener("click", event => {
  const item = event.target.closest("[data-example]");
  if (item) {
    const fromMenu = Boolean(item.closest(".pg-more"));
    selectExample(item.dataset.example);
    list.querySelector(".current button").focus({ preventScroll: true });
    if (fromMenu && playgroundEl.getBoundingClientRect().top < 0) {
      playgroundEl.scrollIntoView({ block: "start" });
    }
  }
  if (event.target.closest("#pgTry")) {
    const next = variant(active);
    if (editor.value === active.code) drafts.set(active, next);
    else if (editor.value === next) drafts.delete(active);
    else return;
    loadExample();
    execute();
  }
});

document.getElementById("pgResetBtn").addEventListener("click", () => {
  drafts.delete(active);
  loadExample();
  runExample();
});
function onEdit() {
  if (busy) stop();
  drafts.set(active, editor.value);
  updateCode();
  updateTrial();
  updateCursor();
  if (result.phase !== "ready") finish({ phase: "ready" });
}

function updateCursor() {
  if (!cursorEl) return;
  const before = editor.value.slice(0, editor.selectionStart);
  const lines = before.split("\n");
  cursorEl.textContent = `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
}

function setFullscreen(open) {
  playgroundEl.classList.toggle("is-fullscreen", open);
  document.documentElement.classList.toggle("pg-lock", open);
  expandBtn.setAttribute("aria-pressed", String(open));
  expandBtn.title = open ? t("退出全屏 (Esc)", "Exit fullscreen (Esc)") : t("全屏编辑", "Toggle fullscreen");
  expandBtn.innerHTML = icon(open ? "minimize" : "full");
  expandBtn.setAttribute("aria-label", expandBtn.title);
  if (open) editor.focus({ preventScroll: true });
  else expandBtn.focus({ preventScroll: true });
}

expandBtn?.addEventListener("click", () => setFullscreen(!playgroundEl.classList.contains("is-fullscreen")));

shareBtn?.addEventListener("click", async () => {
  const url = new URL(location.href);
  url.searchParams.delete("example");
  url.searchParams.set("code", editor.value);
  url.hash = "playground";
  const notice = document.querySelector(".notice");
  try {
    await navigator.clipboard.writeText(url.href);
    if (notice) {
      notice.textContent = t("已复制代码分享链接", "Share link copied");
      setTimeout(() => { if (notice.textContent === t("已复制代码分享链接", "Share link copied")) notice.textContent = ""; }, 1800);
    }
  } catch {
    if (notice) notice.textContent = t("无法访问剪贴板，请手动复制地址", "Clipboard unavailable.");
  }
});

function encodeBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function openEmbedDialog() {
  if (!embedDialog) return;
  const code = editor.value;
  const embedUrl = new URL("./embed.html", location.href);
  const wcScriptUrl = new URL("./lin-playground.js", location.href).href;
  const title = active.id + ".lin";
  embedUrl.searchParams.set("title", title);
  embedUrl.searchParams.set("theme", "auto");
  embedUrl.hash = `code64=${encodeBase64Url(code)}`;
  if (embedIframeEl) {
    embedIframeEl.value = `<iframe src="${embedUrl.href}" style="width:100%;height:420px;border:0;border-radius:12px;overflow:hidden" loading="lazy" title="Lin Playground"></iframe>`;
  }
  if (embedWcEl) {
    const safeCode = code.replace(/<\/script>/gi, "<\\/script>");
    embedWcEl.value = `<script type="module" src="${wcScriptUrl}"></script>\n<lin-playground title="${title}" height="420px">\n<script type="text/plain">\n${safeCode}\n</script>\n</lin-playground>`;
  }
  if (embedPreviewLink) embedPreviewLink.href = embedUrl.href;
  embedDialog.showModal();
}

embedBtn?.addEventListener("click", openEmbedDialog);
embedClose?.addEventListener("click", () => embedDialog?.close());
embedDialog?.addEventListener("click", event => {
  if (event.target === embedDialog) {
    const r = embedDialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
      embedDialog.close();
    }
    return;
  }
  const btn = event.target.closest("[data-embed-copy]");
  if (!btn) return;
  const target = document.getElementById(btn.dataset.embedCopy);
  if (!target) return;
  navigator.clipboard?.writeText(target.value).then(() => {
    const orig = btn.textContent;
    btn.textContent = t("已复制", "Copied");
    setTimeout(() => { btn.textContent = orig; }, 1400);
  }).catch(() => {});
});

// Draggable splitter between editor and console panes.
if (splitter && panes) {
  let dragging = false;
  let manualSplit = null;
  const min = Number(splitter.getAttribute("aria-valuemin"));
  const initial = Number(splitter.getAttribute("aria-valuenow"));

  // Measure wrapped output independently of its scroll viewport. Reserve three
  // lines by default and two even when the divider is dragged all the way down.
  function layoutPanes() {
    const height = panes.clientHeight;
    if (!height) return;
    const line = parseFloat(getComputedStyle(output).lineHeight);
    const header = output.parentElement.offsetHeight - output.offsetHeight;
    const splitFor = pixels => Math.floor(100 * (height - header - pixels - 1) / height);
    const max = Math.max(min, Math.min(84, splitFor(2 * line)));
    const needed = Math.max(3 * line, Math.min(7 * line, outputText.offsetHeight));
    const auto = Math.min(initial, splitFor(needed));
    const pct = Math.max(min, Math.min(max, manualSplit ?? auto));
    splitter.setAttribute("aria-valuemax", max);
    splitter.setAttribute("aria-valuenow", Math.round(pct));
    panes.style.setProperty("--pg-split", `${pct.toFixed(1)}%`);
  }

  function setSplitPct(pct) {
    manualSplit = pct;
    layoutPanes();
  }

  const resize = new ResizeObserver(layoutPanes);
  resize.observe(panes);
  resize.observe(outputText);
  resize.observe(status.parentElement);
  splitter.addEventListener("pointerdown", event => {
    dragging = true;
    splitter.classList.add("is-dragging");
    splitter.setPointerCapture(event.pointerId);
  });
  splitter.addEventListener("pointermove", event => {
    if (!dragging) return;
    const rect = panes.getBoundingClientRect();
    setSplitPct(((event.clientY - rect.top) / rect.height) * 100);
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    splitter.classList.remove("is-dragging");
  };
  splitter.addEventListener("pointerup", endDrag);
  splitter.addEventListener("pointercancel", endDrag);
  splitter.addEventListener("dblclick", () => setSplitPct(null));
  splitter.addEventListener("keydown", event => {
    const cur = Number(splitter.getAttribute("aria-valuenow"));
    if (event.key === "ArrowUp") { event.preventDefault(); setSplitPct(cur - 4); }
    else if (event.key === "ArrowDown") { event.preventDefault(); setSplitPct(cur + 4); }
    else if (event.key === "Enter") { event.preventDefault(); setSplitPct(null); }
  });
}

editor.addEventListener("input", onEdit);
editor.addEventListener("scroll", syncScroll);
editor.addEventListener("click", updateCursor);
editor.addEventListener("keyup", updateCursor);

// Reading the homepage should not download the WASM language server and symbol index.
function enableEditorTools() {
  if (lspDiag) return;
  attachLinAutocomplete(editor);
  attachCtrlInspect(editor, highlight);
  lspDiag = attachLspDiagnostics(editor, highlight, { statusEl: diagStatusEl });
  editor.addEventListener("keydown", onEditorKey);
}
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) {
      enableEditorTools();
      if (!drafts.has(active)) runExample();
    }
  });
  observer.observe(playgroundEl);
  editor.addEventListener("focus", enableEditorTools, { once: true });
} else {
  enableEditorTools();
}

function onEditorKey(event) {
  if (event.isComposing) return;
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    execute();
  } else if (event.key === "Escape") {
    if (playgroundEl.classList.contains("is-fullscreen")) {
      event.preventDefault();
      setFullscreen(false);
    } else {
      output.focus();
    }
  }
}
run.addEventListener("click", () => busy ? stop() : execute());
fmtBtn?.addEventListener("click", () => formatTextareaWithLsp(editor));

// Native disclosure controls share click-away and Escape behavior.
function dismiss(event) {
  for (const menu of document.querySelectorAll("#heroChannel[open], #pgTools[open], .pg-more[open]")) {
    if (event.type === "keydown") {
      menu.open = false;
      menu.querySelector("summary").focus();
      event.preventDefault();
    } else if (!menu.contains(event.target) || (event.type === "click" && event.target.closest("button"))) {
      menu.open = false;
    }
  }
}
document.addEventListener("click", dismiss);
document.addEventListener("focusin", dismiss);
document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || event.defaultPrevented || embedDialog.open) return;
  dismiss(event);
  if (!event.defaultPrevented && playgroundEl.classList.contains("is-fullscreen")) setFullscreen(false);
});

setupDownloads();
const renderAiDemo = setupAiDemo();
const groveCode = document.getElementById("groveCode");
groveCode.innerHTML = highlightLin(groveCode.textContent);
renderExamples();
loadExample();
if (custom || location.hash === "#playground") {
  document.getElementById("playground").scrollIntoView({ behavior: "instant" });
}
mountSite("home", () => {
  renderAiDemo();
  renderExamples();
  renderResult();
  splitter.setAttribute("aria-label", t("调整编辑器和输出区高度", "Resize editor and output"));
  splitter.title = t("拖动调整高度，双击或按 Enter 恢复自动调整", "Drag to resize. Double-click or press Enter to reset.");
  lspDiag?.refreshLabels();
  for (const el of document.querySelectorAll("[data-en-title]")) {
    el.dataset.zhTitle ??= el.title;
    el.title = t(el.dataset.zhTitle, el.dataset.enTitle);
  }
  renderProjects(document.getElementById("projects"), "featured");
});
