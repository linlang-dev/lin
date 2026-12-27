// Standalone embeddable Lin Playground controller (URL/hash config + postMessage API + WASM runner + WASM-LSP).
import { icon, highlightLin } from "./site.js";
import { attachLinAutocomplete } from "./lin-autocomplete.js";
import { attachCtrlInspect } from "./lin-inspector.js";
import { attachLspDiagnostics, formatTextareaWithLsp } from "./lin-lsp-client.js";

const DEFAULT_CODE = `pub fun Main() -> I64 {
    let name = "Lin"
    Println("Hello, \${name}!")
    0
}`;

function parseParams() {
  const out = new URLSearchParams(location.search);
  const hash = location.hash.slice(1);
  if (hash) {
    const hp = new URLSearchParams(hash);
    for (const [k, v] of hp.entries()) out.set(k, v);
  }
  return out;
}

function decodeBase64Url(b64) {
  try {
    const norm = b64.replace(/-/g, "+").replace(/_/g, "/");
    const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
    const bin = atob(norm + pad);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

const params = parseParams();
const truthy = v => v === "1" || v === "true" || v === "yes";

let lang = params.get("lang") || ((navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en");
if (lang !== "zh" && lang !== "en") lang = "en";
const L = (zh, en) => (lang === "zh" ? zh : en);

function applyTheme(mode) {
  const target = mode === "light" || mode === "dark"
    ? mode
    : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = target;
}

const shell = document.getElementById("embedShell");
const panes = document.getElementById("embedPanes");
const splitter = document.getElementById("embedSplitter");
const titleEl = document.getElementById("embedTitle");
const roBadgeEl = document.getElementById("embedRoBadge");
const fmtBtn = document.getElementById("embedFmtBtn");
const resetBtn = document.getElementById("embedResetBtn");
const copyBtn = document.getElementById("embedCopyBtn");
const openLink = document.getElementById("embedOpenLink");
const runBtn = document.getElementById("embedRunBtn");
const gutter = document.getElementById("embedGutter");
const highlight = document.getElementById("embedHighlight");
const editor = document.getElementById("embedEditor");
const outLabel = document.getElementById("embedOutLabel");
const statusEl = document.getElementById("embedStatus");
const outputEl = document.getElementById("embedOutput");
const cursorEl = document.getElementById("embedCursor");
const diagStatusEl = document.getElementById("embedDiagStatus");
const metaEl = document.getElementById("embedMeta");

let initialCode = DEFAULT_CODE;
if (params.has("code64")) {
  initialCode = decodeBase64Url(params.get("code64")) ?? DEFAULT_CODE;
} else if (params.has("code")) {
  initialCode = params.get("code") || DEFAULT_CODE;
}

const title = params.get("title") || "main.lin";
const readonly = truthy(params.get("readonly"));
const hideOpen = truthy(params.get("hideOpen"));
const layout = params.get("layout") || "auto";
const autorun = truthy(params.get("autorun"));

let worker = null;
let busy = false;
let lastResult = { phase: "ready" };
let lspDiag = null;

function notifyParent(type, detail = {}) {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ source: "lin-playground", type, ...detail }, "*");
  }
}

function applyLocale() {
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  outLabel.textContent = L("运行输出", "Output");
  roBadgeEl.textContent = L("只读", "Read-only");
  fmtBtn.title = L("格式化 (Shift+Alt+F)", "Format (Shift+Alt+F)");
  resetBtn.title = L("重置代码", "Reset code");
  copyBtn.title = L("复制代码", "Copy code");
  openLink.title = L("在 Lin Playground 打开", "Open in Lin Playground");
  renderResult();
  lspDiag?.refreshLabels();
}

function updateOpenLink() {
  if (!openLink) return;
  const u = new URL("./index.html", location.href);
  u.searchParams.set("code", editor.value);
  u.hash = "playground";
  openLink.href = u.href;
}

function syncScroll() {
  gutter.scrollTop = highlight.scrollTop = editor.scrollTop;
  highlight.scrollLeft = editor.scrollLeft;
}

function updateCode() {
  const src = editor.value;
  const count = src.split("\n").length;
  gutter.textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
  highlight.innerHTML = highlightLin(src) + (src.endsWith("\n") ? " " : "");
  syncScroll();
  updateOpenLink();
}

function updateCursor() {
  const before = editor.value.slice(0, editor.selectionStart);
  const lines = before.split("\n");
  cursorEl.textContent = `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
}

function renderResult() {
  const { phase, stdout, exitCode, compileMs, runMs, error } = lastResult;
  const failed = error != null || (phase === "done" && exitCode !== 0);
  runBtn.innerHTML = busy
    ? `${icon("stop")}<span>${L("停止", "Stop")}</span>`
    : `${icon("play")}<span>${L("运行", "Run")}</span>`;
  runBtn.classList.toggle("stoppable", busy);

  const labels = {
    ready: L("就绪", "Ready"),
    loading: L("加载编译器", "Loading"),
    compiling: L("编译中", "Compiling"),
    running: L("运行中", "Running"),
    done: L("已完成", "Done"),
    stopped: L("已停止", "Stopped")
  };
  const errLabels = {
    empty: L("请输入代码", "Empty code"),
    loading: L("加载失败", "Load failed"),
    compiling: L("编译失败", "Compile error"),
    running: L("运行异常", "Runtime error")
  };
  statusEl.dataset.state = failed ? "error" : busy ? "busy" : phase;
  statusEl.textContent = error != null ? (errLabels[phase] || L("失败", "Error")) : failed ? `exit ${exitCode}` : labels[phase];

  outputEl.classList.toggle("is-error", failed);
  outputEl.classList.toggle("is-idle", phase === "ready");
  outputEl.textContent = error ?? (phase === "ready"
    ? L("点击「运行」或 Ctrl+Enter 查看输出", "Click Run or press Ctrl+Enter")
    : stdout || (phase === "done" ? L("（无输出）", "(no output)") : ""));

  metaEl.textContent = phase === "done"
    ? `exit ${exitCode} · ${compileMs} ms / ${runMs} ms`
    : `${/Mac/.test(navigator.platform) ? "⌘" : "Ctrl"}+Enter · ${L("LSP 已启用", "LSP enabled")}`;
}

function finish(data) {
  busy = false;
  lastResult = data;
  renderResult();
  if (data.phase === "done" || data.error != null) {
    notifyParent("lin:result", {
      exitCode: data.exitCode ?? (data.error != null ? 1 : 0),
      stdout: data.stdout ?? "",
      error: data.error ?? null,
      compileMs: data.compileMs ?? null,
      runMs: data.runMs ?? null
    });
  }
}

function stop() {
  worker?.terminate();
  worker = null;
  finish({ phase: "stopped" });
}

function execute() {
  if (busy) {
    stop();
    return;
  }
  if (!editor.value.trim()) {
    finish({ phase: "empty", error: L("请先输入 Lin 代码。", "Enter some Lin code first.") });
    return;
  }
  busy = true;
  lastResult = { phase: "loading" };
  renderResult();
  try {
    worker ??= new Worker(new URL("./playground-worker.js", import.meta.url));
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

function setCode(nextCode, { notify = true } = {}) {
  editor.value = String(nextCode ?? "");
  editor.scrollTop = editor.scrollLeft = 0;
  updateCode();
  updateCursor();
  lspDiag?.syncNow();
  if (!busy && lastResult.phase !== "ready") finish({ phase: "ready" });
  if (notify) notifyParent("lin:change", { code: editor.value });
}

// Initial setup
applyTheme(params.get("theme") || "auto");
if (layout === "vertical") shell.classList.add("is-vertical");
else if (layout === "horizontal") shell.classList.add("is-horizontal");
titleEl.textContent = title;
if (hideOpen) openLink.hidden = true;
if (readonly) {
  editor.readOnly = true;
  roBadgeEl.hidden = false;
  fmtBtn.hidden = true;
  resetBtn.hidden = true;
}

editor.value = initialCode;
updateCode();
updateCursor();
applyLocale();

attachLinAutocomplete(editor);
attachCtrlInspect(editor, highlight);
lspDiag = attachLspDiagnostics(editor, highlight, {
  statusEl: diagStatusEl,
  onDiagnostics(diags) {
    notifyParent("lin:diagnostics", { diagnostics: diags });
  }
});

// Events
runBtn.addEventListener("click", execute);
fmtBtn.addEventListener("click", () => formatTextareaWithLsp(editor));
resetBtn.addEventListener("click", () => setCode(initialCode));
copyBtn.addEventListener("click", () => {
  navigator.clipboard?.writeText(editor.value).then(() => {
    const orig = copyBtn.title;
    copyBtn.title = L("已复制", "Copied");
    setTimeout(() => { copyBtn.title = orig; }, 1400);
  }).catch(() => {});
});
editor.addEventListener("input", () => {
  updateCode();
  updateCursor();
  if (!busy && lastResult.phase !== "ready") finish({ phase: "ready" });
  notifyParent("lin:change", { code: editor.value });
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

// Resizable splitter
if (splitter && panes) {
  let dragging = false;
  splitter.addEventListener("pointerdown", event => {
    dragging = true;
    splitter.classList.add("is-dragging");
    splitter.setPointerCapture(event.pointerId);
  });
  splitter.addEventListener("pointermove", event => {
    if (!dragging) return;
    const rect = panes.getBoundingClientRect();
    const isVert = shell.classList.contains("is-vertical") || (matchMedia("(max-width: 600px)").matches && !shell.classList.contains("is-horizontal"));
    if (isVert) {
      const pct = Math.max(25, Math.min(78, ((event.clientY - rect.top) / rect.height) * 100));
      panes.style.gridTemplateRows = `minmax(120px, ${pct.toFixed(1)}%) 5px minmax(90px, 1fr)`;
    } else {
      const pct = Math.max(30, Math.min(82, ((event.clientX - rect.left) / rect.width) * 100));
      panes.style.setProperty("--embed-split", `${pct.toFixed(1)}%`);
    }
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    splitter.classList.remove("is-dragging");
  };
  splitter.addEventListener("pointerup", end);
  splitter.addEventListener("pointercancel", end);
}

// Inbound postMessage API
window.addEventListener("message", event => {
  const data = event.data;
  if (!data || data.source !== "lin-playground-host") return;
  switch (data.type) {
    case "lin:setCode":
      if (typeof data.code === "string") setCode(data.code, { notify: false });
      break;
    case "lin:setTheme":
      applyTheme(data.theme || "auto");
      break;
    case "lin:setLang":
      if (data.lang === "zh" || data.lang === "en") {
        lang = data.lang;
        applyLocale();
      }
      break;
    case "lin:run":
      execute();
      break;
    case "lin:reset":
      setCode(initialCode, { notify: true });
      break;
  }
});

// Listen for OS theme changes when in auto mode
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if ((params.get("theme") || "auto") === "auto") applyTheme("auto");
});

notifyParent("lin:ready", { title, code: editor.value });
if (autorun) execute();
