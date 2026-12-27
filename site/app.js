import { mountSite, release, repo, installers, installCommandsFor, loadReleaseChannels, setupInstaller, t, icon, escapeHtml, highlightLin } from "./site.js";
import { attachLinAutocomplete } from "./lin-autocomplete.js";
import { attachCtrlInspect } from "./lin-inspector.js";
import { attachLspDiagnostics, formatTextareaWithLsp } from "./lin-lsp-client.js";
import { renderProjects } from "./showcase/showcase.js";
import { setupContractDemo } from "./contract-demo.js";
import { compareProgress } from "./contract-example.js";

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

  function applyStableBadge(ver) {
    document.getElementById("release").href = `${repo}/releases/tag/${ver}`;
    document.getElementById("releaseName").textContent = `Lin ${ver}`;
  }

  applyStableBadge(release);
  renderDownloadTarget(release, false);

  loadReleaseChannels().then(info => {
    const stableVer = info.stable || release;
    const preVer = info.prerelease;
    applyStableBadge(stableVer);
    renderDownloadTarget(stableVer, false);

    if (!preVer || preVer === stableVer) return;
    document.getElementById("release").hidden = true;
    document.getElementById("heroChannel").hidden = false;
    channelBar.hidden = false;
    for (const el of document.querySelectorAll('[data-channel-ver="stable"]')) el.textContent = stableVer;
    for (const el of document.querySelectorAll('[data-channel-ver="prerelease"]')) el.textContent = preVer;

    const buttons = [...document.querySelectorAll("#heroChannel [data-channel], #releaseChannel [data-channel]")];
    for (const btn of buttons) {
      btn.addEventListener("click", () => {
        const channel = btn.dataset.channel;
        const isPre = channel === "prerelease";
        for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.channel === channel));
        renderDownloadTarget(isPre ? preVer : stableVer, isPre);
      });
    }
  });
}

const progressExample = {
  name: ["进度条边界", "Progress bounds"],
  guide: "ai-tools/verify",
  topic: ["根据反例修复", "Fixing a counterexample"],
  code: compareProgress
};

const examples = [
  {
    name: ["Hello, Lin!", "Hello, Lin!"],
    guide: "getting-started/hello-world",
    topic: ["第一个 Lin 程序", "Your first Lin program"],
    code: `pub fun Main() -> I64 {
    let name = "Lin"
    Println("Hello, \${name}!")
    0
}`
  },
  progressExample,
  {
    name: ["结构体与函数", "Structs & functions"],
    guide: "types-errors/structs-methods",
    topic: ["结构体与方法", "Structs and methods"],
    code: `struct User {
    pub name: String
    pub score: I64 = 100
}

fun Greet(u: User) -> String {
    "Hello, \${u.name}! score = \${u.score}"
}

pub fun Main() -> I64 {
    let u = User{ name: "Lin" }
    Println(Greet(u))
    0
}`
  },
  {
    name: ["枚举与匹配", "Enum & match"],
    guide: "types-errors/enums-match",
    topic: ["枚举与模式匹配", "Enums and pattern matching"],
    code: `enum Shape {
    Square(I64)
    Rect(I64, I64)
}

fun Area(s: Shape) -> I64 {
    match s {
        .Square(a) => a * a
        .Rect(w, h) => w * h
    }
}

pub fun Main() -> I64 {
    let a = Area(.Square(5))
    let b = Area(.Rect(6, 7))
    Println("Total area: \${a + b}")
    0
}`
  },
  {
    name: ["集合与 JSON", "Lists, maps & JSON"],
    guide: "language-basics/collections",
    topic: ["列表与映射", "Lists and maps"],
    code: `import std.strings
import std.json
import std.path

pub fun Main() -> I64 {
    let nums = [10, 20, 30, 40]
    var sum = 0
    for x in nums { sum += x }
    let scores = ["lin": 100, "wasm": 99]
    let score = scores.GetOr("lin", 0)
    let words = "hello,lin,wasm".Split(",")
    let joined = String.Join(words.AsSlice(), " | ").ToAsciiUpper()
    let lang = match json.Parse("{\\"lang\\":\\"Lin\\"}") {
        .Ok(jv) => jv.GetStr("lang") ?? "?"
        .Err(e) => e.ToString()
    }
    let p = path.Path.New("src/app").Join("main.lin").ToString()
    Println("sum=\${sum}, lin=\${score}")
    Println("strings: \${joined}")
    Println("json: \${lang} | path: \${p}")
    0
}`
  },
  {
    name: ["递归与 box", "Recursion & box"],
    guide: "types-errors/value-vs-box",
    topic: ["值语义与堆分配", "Values and heap allocation"],
    code: `struct Node {
    pub val: I64
    pub next: ?^Node
}

fun Fib(n: I64) -> I64 {
    if n <= 1 { n } else { Fib(n - 1) + Fib(n - 2) }
}

pub fun Main() -> I64 {
    let tail = box Node{ val: 20; next: .None }
    let head = box Node{ val: 22; next: .Some(tail) }
    let rest = if let .Some(n) = head.next { n.val } else { 0 }
    Println("Fib(12) = \${Fib(12)}")
    Println("Sum = \${head.val + rest}")
    0
}`
  },
  {
    name: ["条件编译", "Conditional builds"],
    guide: "unsafe-ffi-nogc/conditional-compile",
    topic: ["条件编译与目标平台", "Conditional builds and targets"],
    code: `@When(BuildTarget.OS == .Wasi)
fun Platform() -> String { "wasm32-wasi" }

@When(BuildTarget.OS != .Wasi)
fun Platform() -> String { "other" }

pub fun Main() -> I64 {
    Println("Target: " + Platform())
    0
}`
  }
];

const presetPicker = document.getElementById("pgPresetPicker");
const presetBtn = document.getElementById("pgPresetBtn");
const presetLabel = document.getElementById("pgPresetLabel");
const presetMenu = document.getElementById("pgPresetMenu");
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
const status = document.getElementById("pgStatus");
const metrics = document.getElementById("pgMetrics");
const run = document.getElementById("pgRunBtn");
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
  run.classList.toggle("stoppable", busy);
  status.dataset.state = failed ? "error" : busy ? "busy" : phase;
  status.textContent = error != null ? errors[phase] : failed ? `exit ${exitCode}` : labels[phase];
  output.classList.toggle("is-error", failed);
  output.classList.toggle("is-idle", phase === "ready");
  output.textContent = error ?? (phase === "ready"
    ? t("点击「运行」查看结果", "Select Run to see the output")
    : stdout || (phase === "done" ? t("（无输出）", "(no output)") : ""));
  metrics.classList.toggle("shortcut", phase !== "done");
  metrics.textContent = phase === "done"
    ? `exit ${exitCode} · ${t("编译", "compile")} ${compileMs} ms · ${t("运行", "run")} ${runMs} ms`
    : (/Mac/.test(navigator.platform) ? "⌘" : "Ctrl") + " + Enter " + t("运行 · Ctrl+Space 补全 · Ctrl+点击查定义", "run · Ctrl+Space complete · Ctrl+Click inspect");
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
    worker.onmessage = ({ data }) => {
      if (data.error != null || data.phase === "done") finish(data);
      else {
        result = data;
        renderResult();
      }
    };
    worker.onerror = event => {
      worker.terminate();
      worker = null;
      finish({ phase: "loading", error: event.message });
    };
    worker.postMessage({ source: editor.value });
  } catch (error) {
    finish({ phase: "loading", error: error.message });
  }
}

let customExample = null;
let selectedPreset = 0;
let focusedPreset = 0;

function allExamples() {
  return customExample ? [...examples, customExample] : examples;
}

function activeExample() {
  return allExamples()[selectedPreset] || examples[0];
}

function renderPresetMenu() {
  const list = allExamples();
  presetLabel.textContent = t(...activeExample().name);
  presetMenu.innerHTML = list.map((ex, i) => `
    <button class="preset-option${i === focusedPreset ? " is-focused" : ""}" type="button" role="option" aria-selected="${i === selectedPreset}" data-idx="${i}">
      <span>${escapeHtml(t(...ex.name))}</span>
      <svg class="icon preset-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>
    </button>
  `).join("");
}

function openPresetMenu() {
  focusedPreset = selectedPreset;
  renderPresetMenu();
  presetMenu.hidden = false;
  presetBtn.setAttribute("aria-expanded", "true");
  presetMenu.querySelector(`[data-idx="${focusedPreset}"]`)?.scrollIntoView({ block: "nearest" });
}

function closePresetMenu() {
  presetMenu.hidden = true;
  presetBtn.setAttribute("aria-expanded", "false");
}

function selectPreset(idx) {
  selectedPreset = idx;
  closePresetMenu();
  renderPresetMenu();
  loadExample();
}

presetBtn.addEventListener("click", () => {
  if (presetMenu.hidden) openPresetMenu();
  else closePresetMenu();
});

presetMenu.addEventListener("click", event => {
  const opt = event.target.closest(".preset-option");
  if (!opt) return;
  selectPreset(Number(opt.dataset.idx));
  presetBtn.focus();
});

presetBtn.addEventListener("keydown", event => {
  const count = allExamples().length;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (presetMenu.hidden) {
      openPresetMenu();
    } else {
      focusedPreset = (focusedPreset + (event.key === "ArrowDown" ? 1 : -1) + count) % count;
      renderPresetMenu();
    }
  } else if (event.key === "Enter" || event.key === " ") {
    if (!presetMenu.hidden) {
      event.preventDefault();
      selectPreset(focusedPreset);
    }
  } else if (event.key === "Escape" && !presetMenu.hidden) {
    event.preventDefault();
    closePresetMenu();
  }
});

document.addEventListener("click", event => {
  if (!presetMenu.hidden && !presetPicker.contains(event.target)) closePresetMenu();
});

function loadExample() {
  if (busy) stop();
  const example = activeExample();
  editor.value = drafts.get(selectedPreset) ?? example.code;
  editor.scrollTop = editor.scrollLeft = 0;
  updateCode();
  updateCursor();
  lspDiag?.syncNow();
  finish({ phase: "ready" });
}

function consumePlaygroundHandoff() {
  let handoff = null;
  try {
    const raw = sessionStorage.getItem("lin-pg-handoff");
    if (raw) {
      sessionStorage.removeItem("lin-pg-handoff");
      handoff = JSON.parse(raw);
    }
  } catch { /* ignore */ }
  const urlCode = new URL(location.href).searchParams.get("code");
  if (!handoff && urlCode) {
    handoff = { code: urlCode, title: "", guide: "getting-started/hello-world" };
  }
  if (!handoff || !handoff.code) return false;
  const label = handoff.title ? handoff.title : t("手册示例", "Guide example");
  customExample = {
    name: [`手册 · ${label}`, `Guide · ${label}`],
    guide: handoff.guide || "getting-started/hello-world",
    topic: [handoff.title || "返回手册章节", handoff.title || "Back to Guide section"],
    code: handoff.code
  };
  selectedPreset = examples.length;
  return true;
}

document.getElementById("pgResetBtn").addEventListener("click", () => {
  drafts.delete(selectedPreset);
  loadExample();
});
function onEdit() {
  drafts.set(selectedPreset, editor.value);
  updateCode();
  updateCursor();
  if (!busy && result.phase !== "ready") finish({ phase: "ready" });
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
  expandBtn.innerHTML = open
    ? `<span class="visually-hidden">${t("退出全屏", "Exit fullscreen")}</span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>`
    : `<span class="visually-hidden">${t("全屏编辑", "Toggle fullscreen")}</span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`;
  if (open) editor.focus();
}

expandBtn?.addEventListener("click", () => setFullscreen(!playgroundEl.classList.contains("is-fullscreen")));

shareBtn?.addEventListener("click", async () => {
  const url = new URL(location.href);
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
  const slug = (activeExample().name?.[1] || "main").toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "main";
  const title = `${slug}.lin`;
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
  function setSplitPct(pct) {
    const clamped = Math.max(38, Math.min(82, pct));
    panes.style.setProperty("--pg-split", `${clamped.toFixed(1)}%`);
  }
  splitter.addEventListener("pointerdown", event => {
    dragging = true;
    splitter.classList.add("is-dragging");
    splitter.setPointerCapture(event.pointerId);
  });
  splitter.addEventListener("pointermove", event => {
    if (!dragging) return;
    const rect = panes.getBoundingClientRect();
    setSplitPct(((event.clientX - rect.left) / rect.width) * 100);
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    splitter.classList.remove("is-dragging");
  };
  splitter.addEventListener("pointerup", endDrag);
  splitter.addEventListener("pointercancel", endDrag);
  splitter.addEventListener("dblclick", () => setSplitPct(65));
  splitter.addEventListener("keydown", event => {
    const cur = parseFloat(getComputedStyle(panes).getPropertyValue("--pg-split")) || 65;
    if (event.key === "ArrowLeft") { event.preventDefault(); setSplitPct(cur - 4); }
    else if (event.key === "ArrowRight") { event.preventDefault(); setSplitPct(cur + 4); }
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
    if (!entry.isIntersecting) return;
    observer.disconnect();
    enableEditorTools();
  }, { rootMargin: "240px 0px" });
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

setupDownloads();
const renderContractDemo = setupContractDemo();
document.getElementById("compareProgress").addEventListener("click", () => {
  selectPreset(examples.indexOf(progressExample));
  execute();
});
const groveCode = document.getElementById("groveCode");
groveCode.innerHTML = highlightLin(groveCode.textContent);
const hasHandoff = consumePlaygroundHandoff();
renderPresetMenu();
loadExample();
if (hasHandoff) {
  document.getElementById("playground")?.scrollIntoView({ behavior: "instant" });
}
mountSite("home", () => {
  renderContractDemo();
  renderPresetMenu();
  renderResult();
  lspDiag?.refreshLabels();
  for (const el of document.querySelectorAll("[data-en-title]")) {
    el.dataset.zhTitle ??= el.title;
    el.title = t(el.dataset.zhTitle, el.dataset.enTitle);
  }
  renderProjects(document.getElementById("projects"), "featured");
});
