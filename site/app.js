const EXAMPLES = {
  server: {
    file: "server.lin",
    cmd: "lin build --target x86_64-linux server.lin",
    out: "HTTP/1.1 listening on :8080 (static zero-libc)",
    code: `import std.http

fun Handle(req: http.Request) -> http.Response {
\tmatch req.path {
\t\t"/health" => http.Response.Ok("ok")
\t\t_ => http.Response.Json("{\\"lang\\":\\"Lin\\",\\"mode\\":\\"full-stack\\"}")
\t}
}

pub fun Main() -> I64 {
\tPrintln("HTTP/1.1 listening on :8080")
\t// Each connection runs on a lightweight M:N coroutine
\tmatch http.Serve("0.0.0.0", 8080, Handle) {
\t\t.Ok(_) => 0
\t\t.Err(e) => { Println("serve error: " + e); 1 }
\t}
}`
  },
  hotfix: {
    file: "hotfix.lin",
    cmd: "lin patch --baseline base.linmeta -o fix_v2.lbc .",
    out: "AOT=30 -> LoadPatch(fix_v2.lbc, 6KB) -> HOT=210 (UI reloaded)",
    code: `import std.hot

pub unsafe var gGold: I64 = 150

// Runs at full AOT speed; patched cleanly via .lbc bytecode
pub fun CalcDamage(atk: I64, crit: Bool) -> I64 {
\tif crit { atk * 2 } else { atk }
}

pub fun Main() -> I64 {
\thot.OnReload((rep: ^hot.HotReport) => {
\t\tPrintln("UI refreshed -> patch #\${rep.patchId}")
\t})
\tPrintln("before: \${CalcDamage(30, false)}")
\t_ = hot.LoadPatchFile("fix_v2.lbc")
\tlet gold = unsafe { gGold }
\tPrintln("after:  \${CalcDamage(30, false)}, gold=\${gold}")
\t0
}`
  },
  model: {
    file: "model.lin",
    cmd: "lin gen . && lin run model.lin",
    out: "{\"id\":42,\"name\":\"Lin\"}",
    code: `type UserId = I64

@Serialize
struct User { pub id: UserId; pub name: String }
enum LoadErr { NotFound(UserId) }

fun FindUser(id: UserId, name: ?String) -> ^User ! LoadErr {
\tif id <= 0 { return .Err(.NotFound(id)) }
\t.Ok(box User{ id: id; name: name ?? "guest" })
}

pub fun Main() -> I64 {
\tlet user = match FindUser(42, .Some("Lin")) {
\t\t.Ok(u) => u
\t\t.Err(_) => return 1
\t}
\tPrintln(user.ToJson())
\t0
}`
  },
  unsafe: {
    file: "ffi_bare.lin",
    cmd: "lin check ffi_bare.lin",
    out: "0 errors · @NoGC & C FFI verified",
    code: `@When(BuildTarget.OS == .Windows)
@Extern("GetTickCount", lib: "kernel32")
unsafe fun WinGetTickCount() -> U32

@ReprC
struct NativePair { pub a: I64; pub b: I64 }

@NoGC
fun SumNative(ptr: *NativePair) -> I64 {
\tunsafe (ptr.a + ptr.b)
}

fun InspectPinned(msg: String) -> I64 {
\tvar pair = NativePair{ a: 19; b: 23 }
\tpin (msg) {
\t\tunsafe {
\t\t\tif (msg.AsPtr() as USize) != (0 as USize) { return SumNative(&pair) }
\t\t}
\t}
\t0
}`
  }
};

const KEYWORDS = new Set([
  "fun", "struct", "enum", "trait", "def", "type", "const", "let", "var",
  "pub", "internal", "import", "as", "if", "else", "for", "in", "match",
  "select", "return", "break", "continue", "defer", "spawn", "box", "pin",
  "unsafe", "panic", "recover", "try", "where", "self", "Self", "dyn",
  "asm", "true", "false"
]);

const TYPES = new Set([
  "I8", "I16", "I32", "I64", "ISize", "U8", "U16", "U32", "U64", "USize",
  "F32", "F64", "Bool", "Char", "String", "StringBuilder", "Unit", "Any",
  "Option", "Result", "List", "Map", "Set", "Array", "Slice", "Seq",
  "MutSeq", "Iter", "Channel", "Sender", "Receiver", "Task", "Mutex",
  "Once", "Ptr", "CFunc", "CChar", "CInt", "CSize", "CVoid"
]);

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function highlightLin(src) {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    if (src[i] === "/" && src[i + 1] === "/") {
      const end = src.indexOf("\n", i);
      const cut = end === -1 ? n : end;
      out += `<span class="tok-com">${escapeHtml(src.slice(i, cut))}</span>`;
      i = cut;
      continue;
    }
    if (src[i] === '"') {
      let j = i + 1;
      while (j < n && src[j] !== '"') {
        if (src[j] === "\\") j += 2;
        else j += 1;
      }
      if (j < n) j += 1;
      out += `<span class="tok-str">${escapeHtml(src.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    if (src[i] === "@" && /[A-Za-z_]/.test(src[i + 1] || "")) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j += 1;
      out += `<span class="tok-attr">${escapeHtml(src.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    if (/[0-9]/.test(src[i])) {
      let j = i;
      while (j < n && /[0-9A-Za-z_.]/.test(src[j])) {
        if (src[j] === "." && src[j + 1] === ".") break;
        j += 1;
      }
      out += `<span class="tok-num">${escapeHtml(src.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(src[i])) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j += 1;
      const word = src.slice(i, j);
      if (KEYWORDS.has(word)) {
        out += `<span class="tok-kw">${word}</span>`;
      } else if (TYPES.has(word)) {
        out += `<span class="tok-ty">${word}</span>`;
      } else if (src[j] === "(") {
        out += `<span class="tok-fn">${word}</span>`;
      } else {
        out += escapeHtml(word);
      }
      i = j;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["->", "<-", "=>", "??", "?.", "==", "!=", "<=", ">="].includes(two)) {
      out += `<span class="tok-op">${escapeHtml(two)}</span>`;
      i += 2;
      continue;
    }
    out += escapeHtml(src[i]);
    i += 1;
  }
  return out;
}

const I18N_EN = {
  "nav.scenarios": "Use Cases",
  "nav.playground": "Playground",
  "nav.tour": "Syntax Tour",
  "nav.features": "Features",
  "nav.arch": "Toolchain",
  "nav.guide": "Guide",
  "nav.docs": "API Docs",
  "nav.index": "Packages",
  "nav.showcase": "Showcase",
  "nav.download": "Download",
  "hero.badge": "General-Purpose Full-Stack · Live Hot Update · Fast M:N Coroutines · 22 Targets",
  "hero.title": "One clean language,<br /><span class=\"jb-gradient-text\">across the entire stack</span>",
  "hero.lead": "From hot-updatable game clients and high-concurrency cloud backends to cross-platform mobile/Web shared libraries and bare-metal firmware — value semantics, concurrent GC, zero-JIT hot patches, and zero external toolchains in one binary.",
  "hero.ctaPlay": "▶ Try Lin in Browser",
  "hero.ctaTour": "Explore Full-Stack",
  "hero.ctaDownload": "Download 0.11.1 ↗",
  "term.run": "RUN",
  "sc.kicker": "ONE LANGUAGE · FULL STACK",
  "sc.heading": "Built for the entire stack",
  "sc.sub": "Stop juggling scripting languages, backend runtimes, mobile glue, and C/C++ — one mental model and one toolchain span all four domains.",
  "sc.s1.kicker": "GAME &amp; INTERACTIVE CLIENT",
  "sc.s1.tag": "Replace Lua · Native Speed",
  "sc.s1.title": "Game Clients &amp; Interactive Apps (Native + Hot Update)",
  "sc.s1.desc": "Runs as full-speed native machine code with low-pause concurrent tri-color GC. Opt into <code>--hot-update</code> to ship KB-sized <code>.lbc</code> bytecode patches via <code>lin patch</code> — zero JIT (App Store friendly), <code>OnReload</code> UI hooks, and <code>--watch</code> live reload in dev.",
  "sc.s2.kicker": "BACKEND &amp; CLOUD NATIVE",
  "sc.s2.tag": "Go-Class Concurrency · Zero-libc",
  "sc.s2.title": "High-Concurrency Backends, CLIs &amp; Cloud Services",
  "sc.s2.desc": "Work-stealing M:N coroutines, fast <code>Channel</code>/<code>select</code>, native IOCP/epoll/kqueue netpoller, and batteries-included <code>std.http</code>, <code>std.net</code>, <code>std.json</code>, <code>std.log</code>, and <code>std.cli</code>. Both Linux x64 and ARM64 emit zero-libc static binaries ready for <code>FROM scratch</code>.",
  "sc.s3.kicker": "MOBILE · DESKTOP · WEB",
  "sc.s3.tag": "One Core · Every Platform",
  "sc.s3.title": "Cross-Platform Mobile, Desktop &amp; Web Libraries",
  "sc.s3.desc": "Cross-compile from any host with zero gcc, LLVM, Android NDK, or Xcode — directly emitting 16KB-aligned Android <code>.so</code>, OpenHarmony, iOS/Simulator <code>.a</code>/<code>.dylib</code>, Desktop, WASM32, and ES Module JS so business logic and protocols stay 100% shared.",
  "sc.s4.kicker": "SYSTEMS &amp; EMBEDDED",
  "sc.s4.tag": "Opt-In Low-Level · Zero Friction",
  "sc.s4.title": "Low-Level FFI &amp; Bare-Metal Escape Hatch",
  "sc.s4.desc": "Zero borrow-checker friction in everyday code; drop into <code>@NoGC</code>, <code>unsafe</code>, <code>pin</code>, <code>@Extern</code>, and <code>bare = true</code> whenever you write engine bindings, real-time hot paths, or RISC-V 32 / ARM Cortex-M firmware.",
  "sh.kicker": "BUILT WITH LIN · SHOWCASE",
  "sh.heading": "See what's built with Lin",
  "sh.sub": "Four flagship open-source projects across full-stack multiplayer, real-time audio DSP, bare-metal firmware, and Godot native extensions.",
  "sh.viewAll": "Explore all 8 projects →",
  "sh.liveBadge": "● Live Demo",
  "sh.tryLive": "Live Demo ↗",
  "sh.source": "Source ↗",
  "sh.viewRepo": "View Repo ↗",
  "sh.c1.kicker": "CLIENT + SERVER FULL STACK",
  "sh.c1.tag": "WebSocket · WASM32",
  "sh.c1.desc": "Multiplayer space-racing game in pure Lin: a native M:N coroutine server handles rooms and WebSocket sync while the same simulation compiles to WASM in the browser.",
  "sh.c2.kicker": "REAL-TIME DSP · CROSS-PLATFORM",
  "sh.c2.tag": "DSP · Native + Web",
  "sh.c2.desc": "4-track subtractive synthesizer and step sequencer sharing one real-time Lin DSP core across a native Windows desktop app and WebAssembly in the browser.",
  "sh.c3.kicker": "BARE-METAL &amp; LOW-LEVEL SYSTEMS",
  "sh.c3.tag": "RV32IM · @NoGC",
  "sh.c3.desc": "Dual-channel digital oscilloscope firmware compiled with <code>bare = true</code> to zero-runtime RISC-V 32, complete with fixed-point FFT and live waveform rendering.",
  "sh.c4.kicker": "ENGINE ECOSYSTEM INTEGRATION",
  "sh.c4.tag": "Godot 4 · GDExtension",
  "sh.c4.desc": "Godot 4 native GDExtension game built on Lin 0.11.0 using <code>[[generators]]</code> binding codegen, <code>GcHandle</code>, and C ABI interop to drive gameplay entities.",
  "pg.kicker": "WASM32 PLAYGROUND · SERVERLESS",
  "pg.heading": "Compile &amp; run Lin right in your browser",
  "pg.sub": "The self-hosted Lin compiler compiled to WebAssembly — emits and runs .wasm locally with zero backend.",
  "pg.p1": "Hello &amp; Struct",
  "pg.p2": "Enum &amp; Match",
  "pg.p3": "List, Map &amp; std.json",
  "pg.p4": "Fib &amp; box",
  "pg.p5": "@When WASM32",
  "pg.reset": "Reset",
  "pg.run": "Run",
  "pg.output": "Output",
  "pg.ready": "Ready · click Run",
  "btn.copy": "Copy",
  "tour.kicker": "SYNTAX IN 5 MINUTES",
  "tour.heading": "5-Minute Syntax Tour",
  "tour.sub": "Read the code directly — one concept per card.",
  "tour.c1.title": "Variables &amp; Returns",
  "tour.c1.note": "<code>let</code> is immutable; <code>var</code> is mutable.",
  "tour.c2.title": "Lists, Maps &amp; Loops",
  "tour.c2.note": "<code>[...]</code> builds lists; <code>[:]</code> builds empty maps.",
  "tour.c3.title": "Value Structs &amp; box",
  "tour.c3.note": "Stack copies by default; add <code>box</code> for GC heap.",
  "tour.c4.title": "Nullable ?T &amp; Result T ! E",
  "tour.c4.note": "<code>??</code> defaults, <code>?.</code> chains, <code>try</code> returns early.",
  "tour.c5.title": "Enums &amp; Exhaustive match",
  "tour.c5.note": "Checked for exhaustiveness with guards &amp; <code>|</code>.",
  "tour.c6.title": "Concurrency &amp; defer",
  "tour.c6.note": "<code>spawn</code> tasks, <code>defer</code> cleans up.",
  "feat.kicker": "SHOW, DON'T TELL",
  "feat.heading": "Advanced features, shown in code",
  "feat.sub": "No type-level gymnastics — built for live hot updates, reflection-free codegen, and clean systems escape hatches.",
  "feat.b1.title": "--hot-update Zero-JIT Hybrid Hot Update",
  "feat.b2.title": "Single-Check [T] Generics &amp; Traits",
  "feat.b3.title": "@Serialize Without Reflection &amp; HTTP",
  "feat.b4.title": "@NoGC Verification, *T Raw Pointers &amp; C FFI",
  "arch.kicker": "SELF-HOSTED CLI &amp; CROSS-COMPILATION",
  "arch.heading": "One binary, zero-dependency cross-builds",
  "arch.sub": "Pure Lin self-hosted compiler &amp; native runtime: cross-compile to 22 Desktop, Mobile, Web &amp; Bare-Metal targets with zero gcc, LLVM, NDK, or Xcode — with built-in tests, benchmarks, hot-patch tooling, package manager, and LSP.",
  "rt.m1.kicker": "NATIVE COMPILER",
  "rt.m1.title": "Pure Lin Single Binary",
  "rt.m1.desc": "Built-in PE64 / ELF64 / Mach-O / WASM / ELF32 &amp; .a/.lib linkers, zero external toolchain",
  "rt.m2.kicker": "CONCURRENT GC",
  "rt.m2.title": "Concurrent Tri-Color GC",
  "rt.m2.desc": "Hybrid write barrier + precise stack maps + 8KB size-class spans for low-pause throughput",
  "rt.m3.kicker": "M:N SCHEDULER",
  "rt.m3.title": "Fast M:N Coroutines &amp; I/O",
  "rt.m3.desc": "Work-stealing + runnext handoff + IOCP/epoll/kqueue with minimal memory footprint",
  "rt.m4.kicker": "HYBRID HOT UPDATE",
  "rt.m4.title": "AOT + Bytecode Hot Update",
  "rt.m4.desc": "Zero VM overhead on unpatched functions; lin patch verifies ABI &amp; emits KB-sized .lbc files",
  "dl.kicker": "GET STARTED · v0.11.1",
  "dl.heading": "Download Lin",
  "dl.sub": "Self-contained zero-dependency bundles with core, std, runtime, and VS Code extension; prefer the one-line installer above.",
  "dl.winLbl": "WINDOWS · NATIVE PE64",
  "dl.win": "Zero gcc needed; native PE64 <code>.exe/.dll/.lib</code> with <code>--hot-update</code> and 17-target cross-builds.",
  "dl.linuxLbl": "LINUX · ZERO-LIBC STATIC ELF64",
  "dl.linux": "Zero external linker; default zero-libc pure-syscall static ELF64, runs directly on Alpine &amp; scratch.",
  "dl.macosLbl": "MACOS · NATIVE MACH-O 64",
  "dl.macos": "Native Mach-O 64 &amp; built-in Ad-hoc signing plus zero-Xcode iOS/Simulator libraries and zero-JIT hot update.",
  "dl.nextBadge": "Coming in 0.12.0",
  "dl.vscodeLbl": "EDITOR · VSIX",
  "dl.vscodeTitle": "VS Code Extension",
  "dl.vscode": "Highlighting, formatting, built-in LSP hover/goto &amp; DWARF breakpoint debugging.",
  "dl.verifyLbl": "CHECKSUMS &amp; RELEASES",
  "dl.verifyTitle": "SHA-256 Checksums &amp; All Releases",
  "dl.verify": "Every release ships with a complete SHA256SUMS manifest for offline verification and version archives.",
  "dl.allReleases": "All Releases ↗",
  "cli.c1": "# Init project &amp; fetch owner/name deps from lin-index",
  "cli.c2": "# Live-reload on save during development (fires std.hot.OnReload)",
  "cli.c3": "# Parallel + cached test suite &amp; statistical benchmarks",
  "cli.c5": "# Emit SHA-256 verified, ABI-checked delta hot-update patch",
  "cli.c6": "# Built-in LSP (diagnostics, hover, goto-def, DWARF debug)",
  "cli.c7": "# Default zero-libc static ELF64 (runs on Alpine &amp; scratch)",
  "cli.c8": "# Cross-compile 16KB-aligned Android .so with zero NDK",
  "cli.c9": "# Cross-compile iOS __.SYMDEF .a static lib with zero Xcode",
  "cli.c10": "# Emit ARM Cortex-M / RISC-V bare-metal firmware (.elf / .bin)",
  "tgt.win64": "Self-hosted fixed-point · Concurrent GC · IOCP · --hot-update · COFF .lib",
  "tgt.lin64": "x86_64 &amp; ARM64 default zero-libc pure-syscall static ELF64 · runs on Alpine &amp; scratch",
  "tgt.linArm": "FreeBSD x86_64 &amp; ARM64 (FreeBSD ABI + kqueue) · zero cross-toolchain",
  "tgt.macArm": "16KB page layout · built-in pure-Lin SHA-256 Ad-hoc signing · --hot-update &amp; kqueue",
  "tgt.mobileElf": "Android device/emulator 16KB-aligned Bionic &amp; OpenHarmony musl .so/.a libraries",
  "tgt.ios": "PLATFORM_IOS &amp; Simulator · @rpath .dylib, __.SYMDEF .a &amp; zero-JIT hot update",
  "tgt.winArm": "Machine 0xAA64 · direct kernel32.dll IAT emission",
  "tgt.wasm": "WASI Preview1 &amp; bare mode · powers this Serverless Playground",
  "tgt.mcu": "RISC-V 32 &amp; ARM Cortex-M bare-metal firmware + RISC-V 64 Linux",
  "src.c1": "# Or bootstrap from source (requires only just, zero C compiler)",
  "src.c2": "# Full test suite + fixed-point bootstrap check",
  "src.c3": "# Link local VS Code extension for development",
  "foot.brand": "Lin Programming Language · Apache-2.0",
  "foot.index": "Package Index",
  "foot.spec": "Spec",
  "foot.roadmap": "Roadmap",
  "foot.releases": "Releases",
  "foot.qq": "QQ Group 344360090"
};

const EN_SNIPPETS = {
  tour1: `const PI = 3.14

fun Add(a: I64, b: I64) -> I64 {
\ta + b   // last expression returns
}

fun Demo() -> I64 {
\tlet name = "Lin"
\tvar count = 0
\tcount += 1
\tAdd(count, 41)
}`,
  tour2: `// Lists & empty List
let nums = [1, 2, 3]
let empty: List[I64] = []

// Maps & empty Map [:]
let scores = ["alice": 95]
let blank: Map[String, I64] = [:]

for x in nums {
\tPrintln("\${x}")
}`,
  bentoHot: `import std.hot

// Register UI reload hook & apply delta .lbc patch live
hot.OnReload((rep: ^hot.HotReport) => {
\tRefreshHud(rep.patchId)
})

_ = hot.LoadPatchFile("fix_v2.lbc")
// Roll back at any time: hot.RevertAll()`,
  bento1: `trait Show { fun Text(self) -> String }

fun Log[T: Show](item: T) {
\tPrintln(item.Text())
}

// Dynamic dispatch & safe downcast
let d: dyn Show = item as dyn Show
if let u = d.Downcast[User]() { Println(u.name) }`,
  bento2: `@Serialize
struct Config {
\tpub host: String
\tpub port: I64 = 8080
}

// Generated at build time by lin gen:
let body = Config{ host: "0.0.0.0" }.ToJson()`
};

const ZH_TITLE = document.title;
const EN_TITLE = "Lin — General-Purpose Full-Stack Native Language";

const codeView = document.getElementById("codeView");
const codeGutter = document.getElementById("codeGutter");
const codePre = document.querySelector(".ide-pre");
const codeCmd = document.getElementById("codeCmd");
const codeOut = document.getElementById("codeOut");
const copyBtn = document.getElementById("copyCodeBtn");
const tabBtns = document.querySelectorAll(".ide-tab");
const langToggle = document.getElementById("langToggle");

let currentTab = "server";
let currentLang = "zh";
const ZH_DEFAULTS = {};
const ZH_SNIPPETS = {};

document.querySelectorAll("[data-i18n]").forEach((el) => {
  ZH_DEFAULTS[el.getAttribute("data-i18n")] = el.innerHTML;
});

document.querySelectorAll("code.lin-snippet[data-snippet]").forEach((el) => {
  ZH_SNIPPETS[el.getAttribute("data-snippet")] = el.textContent || "";
});

function renderExample(key, animate = false) {
  currentTab = key;
  const item = EXAMPLES[key];
  tabBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === key);
  });
  const apply = () => {
    const lines = item.code.split("\n").length;
    codeGutter.innerHTML = Array.from({ length: lines }, (_, i) => i + 1).join("<br />");
    codeCmd.textContent = item.cmd;
    codeOut.textContent = item.out;
    codeView.innerHTML = highlightLin(item.code);
    codePre.classList.remove("switching");
  };
  if (animate) {
    codePre.classList.add("switching");
    setTimeout(apply, 100);
  } else {
    apply();
  }
}

function highlightAllSnippets(lang = currentLang) {
  document.querySelectorAll("code.lin-snippet").forEach((el) => {
    const id = el.getAttribute("data-snippet");
    const raw =
      id && lang === "en" && EN_SNIPPETS[id]
        ? EN_SNIPPETS[id]
        : id && ZH_SNIPPETS[id]
          ? ZH_SNIPPETS[id]
          : el.textContent || "";
    el.innerHTML = highlightLin(raw);
  });
}

function applyLang(lang, persist = false) {
  currentLang = lang;
  if (persist) {
    try { localStorage.setItem("lin-site-lang", lang); } catch {}
  }
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  document.title = lang === "en" ? EN_TITLE : ZH_TITLE;
  langToggle.textContent = lang === "en" ? "中文" : "EN";
  const dict = lang === "en" ? I18N_EN : ZH_DEFAULTS;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] !== undefined) el.innerHTML = dict[key];
  });
  highlightAllSnippets(lang);
}

function detectInitialLang() {
  try {
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get("lang");
    if (qLang === "en" || qLang === "zh") return qLang;
    const saved = localStorage.getItem("lin-site-lang");
    if (saved === "en" || saved === "zh") return saved;
  } catch {}
  const navLangs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"]);
  const primary = String(navLangs[0] || "en").toLowerCase();
  return primary.startsWith("zh") ? "zh" : "en";
}

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => renderExample(btn.dataset.tab, true));
});

copyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(EXAMPLES[currentTab].code);
    copyBtn.textContent = currentLang === "en" ? "Copied!" : "已复制!";
    setTimeout(() => {
      copyBtn.textContent = currentLang === "en" ? "Copy" : "复制";
    }, 1500);
  } catch {
    copyBtn.textContent = currentLang === "en" ? "Failed" : "失败";
  }
});

langToggle.addEventListener("click", () => {
  applyLang(currentLang === "zh" ? "en" : "zh", true);
});

const themeToggle = document.getElementById("themeToggle");
function syncThemeButton() {
  if (!themeToggle) return;
  const isLight = document.documentElement.getAttribute("data-theme") === "light";
  themeToggle.textContent = isLight ? "☾" : "☀";
  themeToggle.title = isLight ? "Dark mode" : "Light mode";
}
if (themeToggle) {
  syncThemeButton();
  themeToggle.addEventListener("click", () => {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    if (isLight) {
      document.documentElement.removeAttribute("data-theme");
      localStorage.setItem("lin-doc-theme", "dark");
    } else {
      document.documentElement.setAttribute("data-theme", "light");
      localStorage.setItem("lin-doc-theme", "light");
    }
    syncThemeButton();
  });
}

// Mobile navigation drawer
const mobileNavToggle = document.getElementById("mobileNavToggle");
const mobileNavDrawer = document.getElementById("mobileNavDrawer");
function setMobileNavOpen(open) {
  if (!mobileNavToggle || !mobileNavDrawer) return;
  mobileNavDrawer.hidden = !open;
  mobileNavToggle.setAttribute("aria-expanded", open ? "true" : "false");
}
if (mobileNavToggle && mobileNavDrawer) {
  mobileNavToggle.addEventListener("click", () => {
    setMobileNavOpen(mobileNavDrawer.hidden);
  });
  mobileNavDrawer.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setMobileNavOpen(false));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !mobileNavDrawer.hidden) setMobileNavOpen(false);
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 820 && !mobileNavDrawer.hidden) setMobileNavOpen(false);
  });
}

// Hero quick install switcher & copy
const INSTALL_CMDS = {
  unix: { prompt: "$", cmd: "curl -fsSL https://mogud.github.io/lin/install.sh | sh" },
  win: { prompt: "PS>", cmd: "irm https://mogud.github.io/lin/install.ps1 | iex" }
};
const installTabs = document.querySelectorAll(".install-tab");
const installPrompt = document.getElementById("installPrompt");
const installCmdEl = document.getElementById("installCmd");
const installCopyBtn = document.getElementById("installCopyBtn");
let currentInstallOs = /Win/i.test(navigator.platform || navigator.userAgent || "") ? "win" : "unix";

function renderInstallOs(os) {
  currentInstallOs = os === "win" ? "win" : "unix";
  const cfg = INSTALL_CMDS[currentInstallOs];
  if (installPrompt) installPrompt.textContent = cfg.prompt;
  if (installCmdEl) installCmdEl.textContent = cfg.cmd;
  installTabs.forEach((btn) => {
    const active = btn.dataset.os === currentInstallOs;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
}
if (installTabs.length && installCmdEl) {
  renderInstallOs(currentInstallOs);
  installTabs.forEach((btn) => {
    btn.addEventListener("click", () => renderInstallOs(btn.dataset.os));
  });
}
if (installCopyBtn) {
  installCopyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_CMDS[currentInstallOs].cmd);
      installCopyBtn.textContent = currentLang === "en" ? "Copied!" : "已复制!";
      setTimeout(() => {
        installCopyBtn.textContent = currentLang === "en" ? "Copy" : "复制";
      }, 1500);
    } catch {
      installCopyBtn.textContent = currentLang === "en" ? "Failed" : "失败";
    }
  });
}

const qqCopyBtn = document.getElementById("qqCopyBtn");
if (qqCopyBtn) {
  qqCopyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText("344360090");
      qqCopyBtn.textContent = currentLang === "en" ? "Copied: 344360090" : "已复制 QQ 群: 344360090";
      setTimeout(() => {
        qqCopyBtn.textContent = currentLang === "en" ? "QQ Group 344360090" : "QQ 群 344360090";
      }, 1500);
    } catch {}
  });
}

document.querySelectorAll(".spotlight").forEach((el) => {
  el.addEventListener("mousemove", (e) => {
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  });
});

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in-view");
        observer.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.1 }
);
document.querySelectorAll(".reveal:not(.in-view)").forEach((el, idx) => {
  el.style.transitionDelay = `${Math.min((idx % 3) * 65, 160)}ms`;
  observer.observe(el);
});

const navAnchors = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
const sections = navAnchors
  .map((a) => document.querySelector(a.getAttribute("href")))
  .filter(Boolean);

window.addEventListener(
  "scroll",
  () => {
    const pos = window.scrollY + 150;
    let activeId = "";
    sections.forEach((sec) => {
      if (pos >= sec.offsetTop) activeId = sec.id;
    });
    navAnchors.forEach((a) => {
      a.classList.toggle("active", a.getAttribute("href") === `#${activeId}`);
    });
  },
  { passive: true }
);

const initialLang = detectInitialLang();
if (initialLang === "en") {
  applyLang("en", false);
} else {
  highlightAllSnippets("zh");
}
renderExample("server", false);

// --- Serverless WASM32 Playground ---
const PG_PRESETS = {
  hello: `struct User {
\tpub name: String
\tpub score: I64 = 100
}

fun Greet(u: User) -> String {
\t"Hello, \${u.name}! score = \${u.score}"
}

pub fun Main() -> I64 {
\tlet u = User{ name: "Lin" }
\tPrintln(Greet(u))
\t0
}`,
  match: `enum Shape {
\tCircle(I64)
\tRect(I64, I64)
}

fun Area(s: Shape) -> I64 {
\tmatch s {
\t\t.Circle(r) => r * r * 3
\t\t.Rect(w, h) => w * h
\t}
}

pub fun Main() -> I64 {
\tlet c = Area(.Circle(5))
\tlet r = Area(.Rect(6, 7))
\tPrintln("circle=\${c}, rect=\${r}, total=\${c + r}")
\t0
}`,
  std: `import std.strings
import std.json
import std.path

pub fun Main() -> I64 {
\tlet nums = [10, 20, 30, 40]
\tvar sum = 0
\tfor x in nums { sum += x }
\tlet scores = ["lin": 100, "wasm": 99]
\tlet linScore = scores.GetOr("lin", 0)
\tlet words = "hello,lin,wasm".Split(",")
\tlet joined = String.Join(words, " | ").ToUpper()
\tlet jv = json.JsonValue.Parse("{\\"lang\\":\\"Lin\\",\\"ver\\":2}")
\tlet lang = match *jv.Get("lang") {
\t\t.Str(s) => s
\t\t_ => "?"
\t}
\tlet p = path.Path.New("src/app").Join("main.lin").ToString()
\tPrintln("sum=\${sum}, lin=\${linScore}")
\tPrintln("strings: \${joined}")
\tPrintln("json: \${lang} | path: \${p}")
\t0
}`,
  fib: `struct Node {
\tpub val: I64
\tpub next: ?^Node
}

fun Fib(n: I64) -> I64 {
\tif n <= 1 { n } else { Fib(n - 1) + Fib(n - 2) }
}

pub fun Main() -> I64 {
\tlet n2 = box Node{ val: 20; next: .None }
\tlet n1 = box Node{ val: 22; next: .Some(n2) }
\tlet sum = n1.val + if let .Some(nxt) = n1.next { nxt.val } else { 0 }
\tPrintln("Fib(12) = \${Fib(12)}, box sum = \${sum}")
\t0
}`,
  when: `@When(BuildTarget.POINTER_WIDTH == 32 && BuildTarget.OS == .Wasi)
fun Platform() -> String { "wasm32-wasi (in browser!)" }

@When(!(BuildTarget.POINTER_WIDTH == 32 && BuildTarget.OS == .Wasi))
fun Platform() -> String { "native desktop" }

pub fun Main() -> I64 {
\tPrintln("Target: " + Platform())
\tvar acc = 0
\tvar i = 1
\tfor i <= 10 {
\t\tacc += i
\t\ti += 1
\t}
\tPrintln("sum(1..10) = \${acc}")
\t0
}`
};

const pgEditor = document.getElementById("pgEditor");
const pgGutter = document.getElementById("pgGutter");
const pgHighlight = document.getElementById("pgHighlight");
const pgHighlightPre = document.getElementById("pgHighlightPre");
const pgOutput = document.getElementById("pgOutput");
const pgStatus = document.getElementById("pgStatus");
const pgRunBtn = document.getElementById("pgRunBtn");
const pgResetBtn = document.getElementById("pgResetBtn");
const pgPresetBtns = Array.from(document.querySelectorAll(".pg-preset"));

let pgCurrentPreset = "hello";
let pgCompilerBundlePromise = null;

function pgSyncScroll() {
  if (!pgEditor) return;
  if (pgGutter) pgGutter.scrollTop = pgEditor.scrollTop;
  if (pgHighlightPre) {
    pgHighlightPre.scrollTop = pgEditor.scrollTop;
    pgHighlightPre.scrollLeft = pgEditor.scrollLeft;
  }
}

function pgUpdateGutter() {
  if (!pgEditor) return;
  const val = pgEditor.value;
  if (pgGutter) {
    const lineCount = val.split("\n").length;
    let nums = "";
    for (let i = 1; i <= lineCount; i += 1) {
      nums += `${i}\n`;
    }
    pgGutter.textContent = nums;
  }
  if (pgHighlight) {
    pgHighlight.innerHTML = highlightLin(val.endsWith("\n") ? val + " " : val);
  }
  pgSyncScroll();
}

function pgSetStatus(text, cls) {
  if (!pgStatus) return;
  pgStatus.textContent = text;
  pgStatus.className = "pg-status" + (cls ? " " + cls : "");
}

function pgLoadPreset(key) {
  pgCurrentPreset = key;
  pgPresetBtns.forEach((b) => b.classList.toggle("active", b.dataset.preset === key));
  if (pgEditor) {
    pgEditor.value = PG_PRESETS[key] || "";
    pgUpdateGutter();
  }
}

async function pgGetCompilerBundle() {
  if (window.location.protocol === "file:") {
    throw new Error(
      currentLang === "en"
        ? "Browsers block fetching .wasm over file://. Please open via a local HTTP server (e.g. `just preview-site` or GitHub Pages)."
        : "浏览器安全策略禁止在 file:// 协议下加载 .wasm 文件。\n请通过本地 HTTP 服务打开（例如运行 `just preview-site` 后访问 http://localhost:8080，或部署到 GitHub Pages）。"
    );
  }
  if (!pgCompilerBundlePromise) {
    pgCompilerBundlePromise = (async () => {
      const [wasmResp, vfsResp] = await Promise.all([
        fetch("./lin-compiler.wasm?v=0.11.1-pg2"),
        fetch("./vfs.json?v=0.11.1-pg2").catch(() => null)
      ]);
      if (!wasmResp.ok) {
        throw new Error(`Failed to fetch lin-compiler.wasm (HTTP ${wasmResp.status})`);
      }
      const [bytes, vfs] = await Promise.all([
        wasmResp.arrayBuffer(),
        vfsResp && vfsResp.ok ? vfsResp.json() : Promise.resolve({})
      ]);
      const mod = await WebAssembly.compile(bytes);
      return { mod, vfs };
    })().catch((err) => {
      pgCompilerBundlePromise = null;
      throw err;
    });
  }
  return pgCompilerBundlePromise;
}

class WasiProcExit extends Error {
  constructor(code) {
    super(`exit(${code})`);
    this.code = code;
  }
}

async function pgRunUserWasm(wasmBytes) {
  const decoder = new TextDecoder("utf-8");
  let stdout = "";
  let mem = null;
  const imports = {
    wasi_snapshot_preview1: {
      fd_write(fd, iovs, iovsLen, nwrittenPtr) {
        if (!mem) return 0;
        const dv = new DataView(mem.buffer);
        let total = 0;
        for (let i = 0; i < iovsLen; i += 1) {
          const ptr = dv.getUint32(iovs + i * 8, true);
          const len = dv.getUint32(iovs + i * 8 + 4, true);
          if (len > 0) {
            const chunk = new Uint8Array(mem.buffer, ptr, len);
            stdout += decoder.decode(chunk, { stream: true });
            total += len;
          }
        }
        dv.setUint32(nwrittenPtr, total, true);
        return 0;
      },
      proc_exit(code) {
        throw new WasiProcExit(code);
      },
      clock_time_get(_clockId, _precision, timePtr) {
        if (!mem) return 0;
        const dv = new DataView(mem.buffer);
        dv.setBigUint64(timePtr, BigInt(Math.floor(performance.now() * 1e6)), true);
        return 0;
      }
    }
  };
  const { instance } = await WebAssembly.instantiate(wasmBytes, imports);
  mem = instance.exports.memory;
  let exitCode = 0;
  try {
    if (typeof instance.exports._start === "function") {
      instance.exports._start();
    } else if (typeof instance.exports.Main === "function") {
      exitCode = Number(instance.exports.Main());
    }
  } catch (e) {
    if (e instanceof WasiProcExit) {
      exitCode = e.code;
    } else {
      throw e;
    }
  }
  stdout += decoder.decode();
  return { stdout, exitCode };
}

let pgCompilerInst = null;

async function pgGetCompilerInst(mod, vfs) {
  if (pgCompilerInst && pgCompilerInst.exports.memory.buffer.byteLength <= 160 * 1024 * 1024) {
    return pgCompilerInst;
  }
  const inst = await WebAssembly.instantiate(mod, {});
  const encoder = new TextEncoder();
  if (typeof inst.exports.LinWasmVfsAdd === "function" && vfs) {
    for (const [vPath, vSrc] of Object.entries(vfs)) {
      const pBytes = encoder.encode(vPath);
      const sBytes = encoder.encode(vSrc);
      const pPtr = Number(inst.exports.LinWasmAlloc(BigInt(pBytes.length)));
      new Uint8Array(inst.exports.memory.buffer, pPtr, pBytes.length).set(pBytes);
      const sPtr = Number(inst.exports.LinWasmAlloc(BigInt(sBytes.length)));
      new Uint8Array(inst.exports.memory.buffer, sPtr, sBytes.length).set(sBytes);
      inst.exports.LinWasmVfsAdd(BigInt(pPtr), BigInt(pBytes.length), BigInt(sPtr), BigInt(sBytes.length));
    }
  }
  pgCompilerInst = inst;
  return inst;
}

async function pgRun() {
  if (!pgEditor || !pgOutput || !pgRunBtn) return;
  if (!pgEditor.value.trim()) {
    pgOutput.textContent = currentLang === "en" ? "Please enter some Lin code first." : "请先输入 Lin 代码。";
    pgOutput.classList.add("is-error");
    return;
  }
  pgRunBtn.disabled = true;
  pgOutput.classList.remove("is-error");
  try {
    pgSetStatus(currentLang === "en" ? "Loading WASM compiler..." : "正在加载 WASM 编译器...", "busy");
    const { mod, vfs } = await pgGetCompilerBundle();

    pgSetStatus(currentLang === "en" ? "Compiling..." : "编译中...", "busy");
    await new Promise((r) => setTimeout(r, 0));

    const inst = await pgGetCompilerInst(mod, vfs);
    const encoder = new TextEncoder();
    const decoder = new TextDecoder("utf-8");
    const srcBytes = encoder.encode(pgEditor.value);
    const ptr = Number(inst.exports.LinWasmAlloc(BigInt(srcBytes.length)));
    new Uint8Array(inst.exports.memory.buffer, ptr, srcBytes.length).set(srcBytes);

    const t0 = performance.now();
    const rc = Number(inst.exports.LinWasmCompile(BigInt(ptr), BigInt(srcBytes.length)));
    const compileMs = performance.now() - t0;

    const outPtr = Number(inst.exports.LinWasmResultPtr());
    const outLen = Number(inst.exports.LinWasmResultLen());
    if (rc !== 0) {
      const errText = decoder.decode(new Uint8Array(inst.exports.memory.buffer, outPtr, outLen));
      pgOutput.textContent = errText || "Compilation failed.";
      pgOutput.classList.add("is-error");
      pgSetStatus(
        currentLang === "en"
          ? `Compile error · ${compileMs.toFixed(0)}ms`
          : `编译失败 · ${compileMs.toFixed(0)}ms`,
        "err"
      );
      return;
    }

    const userWasm = new Uint8Array(inst.exports.memory.buffer.slice(outPtr, outPtr + outLen));
    const t1 = performance.now();
    const { stdout, exitCode } = await pgRunUserWasm(userWasm);
    const runMs = performance.now() - t1;

    pgOutput.textContent = stdout || (currentLang === "en" ? "(no output)" : "（无输出）");
    pgSetStatus(
      currentLang === "en"
        ? `OK (exit ${exitCode}) · compile ${compileMs.toFixed(0)}ms · run ${runMs.toFixed(1)}ms · ${outLen}B wasm`
        : `完成 (exit ${exitCode}) · 编译 ${compileMs.toFixed(0)}ms · 运行 ${runMs.toFixed(1)}ms · ${outLen}B wasm`,
      exitCode === 0 ? "ok" : "err"
    );
  } catch (err) {
    pgCompilerInst = null;
    pgOutput.textContent = String(err && err.message ? err.message : err);
    pgOutput.classList.add("is-error");
    pgSetStatus(currentLang === "en" ? "Runtime error" : "运行异常", "err");
  } finally {
    pgRunBtn.disabled = false;
  }
}

if (pgEditor) {
  pgLoadPreset("hello");
  pgEditor.addEventListener("input", pgUpdateGutter);
  pgEditor.addEventListener("scroll", pgSyncScroll);
  pgEditor.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      pgRun();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const s = pgEditor.selectionStart;
      const end = pgEditor.selectionEnd;
      pgEditor.value = pgEditor.value.slice(0, s) + "\t" + pgEditor.value.slice(end);
      pgEditor.selectionStart = pgEditor.selectionEnd = s + 1;
      pgUpdateGutter();
    }
  });
}

pgPresetBtns.forEach((btn) => {
  btn.addEventListener("click", () => pgLoadPreset(btn.dataset.preset));
});

if (pgResetBtn) {
  pgResetBtn.addEventListener("click", () => pgLoadPreset(pgCurrentPreset));
}

if (pgRunBtn) {
  pgRunBtn.addEventListener("click", pgRun);
}
