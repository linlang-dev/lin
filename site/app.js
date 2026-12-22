import { mountSite, release, repo, installers, t, icon, highlightLin } from "./site.js";
import { renderProjects } from "./showcase/showcase.js";

function setupDownloads() {
  const shell = document.getElementById("shell");
  const command = document.getElementById("installCmd");
  shell.value = /Windows/.test(navigator.userAgent) ? "win" : "unix";
  const select = () => { command.textContent = installers[shell.value]; };
  shell.addEventListener("change", select);
  select();

  // Keep the full command available on phones without squeezing it into the hero.
  const installer = document.querySelector(".installer");
  const hero = installer.parentElement;
  const compact = matchMedia("(max-width: 1080px)");
  function placeInstaller() {
    if (compact.matches) document.querySelector(".download-note").after(installer);
    else hero.append(installer);
  }
  compact.addEventListener("change", placeInstaller);
  placeInstaller();

  const files = `${repo}/releases/download/${release}`;
  const binary = suffix => `${files}/lin-${release}-${suffix}`;
  document.getElementById("release").href = `${repo}/releases/tag/${release}`;
  document.getElementById("releaseName").textContent = `Lin ${release}`;
  document.getElementById("downloadVersion").textContent = `Lin v${release}`;
  document.getElementById("vsix").href = binary("vscode.vsix");
  document.getElementById("checksums").href = `${files}/SHA256SUMS.txt`;

  const platforms = [
    ["Windows", "zip", ["x86_64", "aarch64"]],
    ["macOS", "tar.gz", ["aarch64"]],
    ["Linux", "tar.gz", ["x86_64", "aarch64", "riscv64", "loongarch64"]]
  ];
  document.getElementById("downloads").innerHTML = platforms.map(([os, format, architectures]) =>
    `<div class="download-row">
      <h3>${os} <small>.${format}</small></h3>
      <div>${architectures.map(arch => {
        const file = binary(`${os.toLowerCase()}-${arch}.${format}`);
        return `<a href="${file}" aria-label="${os} ${arch}">${arch}${icon("download")}</a>`;
      }).join("")}</div>
    </div>`
  ).join("");
}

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

const preset = document.getElementById("pgPreset");
const editor = document.getElementById("pgEditor");
const highlight = document.getElementById("pgHighlight");
const gutter = document.getElementById("pgGutter");
const output = document.getElementById("pgOutput");
const status = document.getElementById("pgStatus");
const metrics = document.getElementById("pgMetrics");
const run = document.getElementById("pgRunBtn");
const learn = document.getElementById("pgLearn");

let worker;
let busy = false;
let result = { phase: "ready" };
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
    : (/Mac/.test(navigator.platform) ? "⌘" : "Ctrl") + " + Enter " + t("运行 · Esc 移至输出", "run · Esc focus output");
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

function updateTopic() {
  const example = examples[preset.selectedIndex];
  learn.href = `guide/index.html#${example.guide}`;
  learn.querySelector("span").textContent = t(...example.topic);
}

function loadExample() {
  if (busy) stop();
  editor.value = drafts.get(preset.selectedIndex) ?? examples[preset.selectedIndex].code;
  editor.scrollTop = editor.scrollLeft = 0;
  updateCode();
  updateTopic();
  finish({ phase: "ready" });
}

preset.addEventListener("change", loadExample);
document.getElementById("pgResetBtn").addEventListener("click", () => {
  drafts.delete(preset.selectedIndex);
  loadExample();
});
function onEdit() {
  drafts.set(preset.selectedIndex, editor.value);
  updateCode();
  if (!busy && result.phase !== "ready") finish({ phase: "ready" });
}
editor.addEventListener("input", onEdit);
editor.addEventListener("scroll", syncScroll);
editor.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    execute();
  } else if (event.key === "Escape") {
    output.focus();
  } else if (event.key === "Tab" && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    editor.setRangeText("\t", editor.selectionStart, editor.selectionEnd, "end");
    onEdit();
  }
});
run.addEventListener("click", () => busy ? stop() : execute());

setupDownloads();
for (const example of examples) preset.add(new Option(t(...example.name)));
loadExample();
mountSite("home", () => {
  examples.forEach((example, i) => { preset.options[i].text = t(...example.name); });
  updateTopic();
  renderResult();
  renderProjects(document.getElementById("projects"), "featured");
});
