const I18N_EN = {
  "nav.playground": "Playground",
  "nav.showcase": "Showcase",
  "nav.guide": "Guide",
  "nav.docs": "API Docs",
  "nav.index": "Packages",
  "nav.download": "Download",
  "page.kicker": "LIN SHOWCASE · BUILT WITH LIN",
  "page.title": "Real projects <span class=\"jb-gradient-text\">built with Lin</span>",
  "page.lead": "Every project here is compiled by the self-hosted Lin compiler: from instant-play WebAssembly / JS web apps, native desktop &amp; hot-updatable games, and bare-metal RISC-V 32 firmware to Godot 4 native extensions.",
  "filter.all": "All (8)",
  "filter.web": "Live in Browser",
  "filter.desktop": "Desktop &amp; Games",
  "filter.systems": "Systems &amp; Bare-Metal",
  "filter.engine": "Engines &amp; Hot-Update",
  "sec.flagship": "Four Flagship Projects",
  "sec.flagshipSub": "Full-stack multiplayer · Real-time cross-platform DSP · Bare-metal systems · Engine interop",
  "sec.more": "More Real-World Projects",
  "sec.moreSub": "WASM/JS dual-backend · Live .lbc hot-update &amp; rollback · Pure-Lin emulator · Native desktop app",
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
  "sh.c5.kicker": "DUAL WEB BACKENDS · SAME SOURCE",
  "sh.c5.tag": "WASM32 ↔ JS ESM",
  "sh.c5.desc": "Browser pixel-art studio compiling the exact same pure-Lin core to both <code>wasm32-none</code> and ES Module JavaScript with one-click live backend switching.",
  "sh.c6.kicker": "NATIVE CLIENT · IN-MATCH HOT UPDATE",
  "sh.c6.tag": "--hot-update · .lbc",
  "sh.c6.title": "Mosslight Defense (Tower)",
  "sh.c6.desc": "Native Lin tower-defense game demonstrating <code>--hot-update</code> and <code>lin patch</code>: apply KB-sized delta <code>.lbc</code> balance &amp; skill patches mid-match with safe rollback.",
  "sh.c7.kicker": "SYSTEMS EMULATION · PURE LIN",
  "sh.c7.tag": "RV32IM · ELF · ramfb",
  "sh.c7.title": "RV32 Bare-Metal Emulator",
  "sh.c7.desc": "Zero-dependency RISC-V 32IM emulator in pure Lin featuring an ELF loader, UART, machine timer, and native <code>ramfb</code> display window for hosting bare-metal firmware.",
  "sh.c8.kicker": "NATIVE DESKTOP APP",
  "sh.c8.tag": "Win64 PE64 · Zero Deps",
  "sh.c8.title": "Star Typist (Type)",
  "sh.c8.desc": "Native Windows space-themed typing trainer built in pure Lin with multi-stage drills, live telemetry charts, custom word packs, and a standalone native UI.",
  "eco.kicker": "PACKAGE ECOSYSTEM · LIN-INDEX",
  "eco.title": "Official Package Index &amp; Pure-Lin Libraries",
  "eco.desc": "Install packages with <code>lin add owner/name</code> from <code>lin-index</code> — 100% pure Lin with zero C glue.",
  "eco.browse": "Browse lin-index ↗",
  "eco.p1": "SemVer 2.0.0 parsing, comparison &amp; range matching",
  "eco.p2": "UUID v4 / v7 generation, parsing &amp; formatting",
  "eco.p3": "Terminal ANSI styling, truecolor &amp; cursor control",
  "eco.p4": ".env file parsing &amp; environment loading",
  "foot.brand": "Lin Programming Language · Apache-2.0",
  "foot.home": "Home",
  "foot.index": "Package Index",
  "foot.spec": "Spec",
  "foot.releases": "Releases"
};

const ZH_TITLE = document.title;
const EN_TITLE = "Showcase — Built with Lin";
const ZH_DEFAULTS = {};
document.querySelectorAll("[data-i18n]").forEach((el) => {
  ZH_DEFAULTS[el.getAttribute("data-i18n")] = el.innerHTML;
});

let currentLang = "zh";
const langToggle = document.getElementById("langToggle");

function applyLang(lang, persist = false) {
  currentLang = lang;
  if (persist) {
    try { localStorage.setItem("lin-site-lang", lang); } catch {}
  }
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  document.title = lang === "en" ? EN_TITLE : ZH_TITLE;
  if (langToggle) langToggle.textContent = lang === "en" ? "中文" : "EN";
  const dict = lang === "en" ? I18N_EN : ZH_DEFAULTS;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] !== undefined) el.innerHTML = dict[key];
  });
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
  return String(navLangs[0] || "en").toLowerCase().startsWith("zh") ? "zh" : "en";
}

if (langToggle) {
  langToggle.addEventListener("click", () => {
    applyLang(currentLang === "zh" ? "en" : "zh", true);
  });
}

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

const mobileNavToggle = document.getElementById("mobileNavToggle");
const mobileNavDrawer = document.getElementById("mobileNavDrawer");
function setMobileNavOpen(open) {
  if (!mobileNavToggle || !mobileNavDrawer) return;
  mobileNavDrawer.hidden = !open;
  mobileNavToggle.setAttribute("aria-expanded", open ? "true" : "false");
}
if (mobileNavToggle && mobileNavDrawer) {
  mobileNavToggle.addEventListener("click", () => setMobileNavOpen(mobileNavDrawer.hidden));
  mobileNavDrawer.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", () => setMobileNavOpen(false));
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !mobileNavDrawer.hidden) setMobileNavOpen(false);
  });
}

// Category filter
const filterBtns = document.querySelectorAll(".sc-filter-btn");
const cards = document.querySelectorAll(".showcase-card");
const flagshipHead = document.getElementById("flagshipHead");
const moreHead = document.getElementById("moreHead");

function applyFilter(filter) {
  filterBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === filter);
  });
  cards.forEach((card) => {
    const cats = (card.dataset.cats || "").split(/\s+/);
    const show = filter === "all" || cats.includes(filter);
    card.classList.toggle("is-hidden", !show);
    if (show) card.classList.add("in-view");
  });
  if (flagshipHead) {
    const visibleFlagship = flagshipHead.parentElement.querySelectorAll(".showcase-card:not(.is-hidden)").length;
    flagshipHead.style.display = visibleFlagship > 0 ? "" : "none";
  }
  if (moreHead) {
    const visibleMore = moreHead.parentElement.querySelectorAll(".showcase-card:not(.is-hidden)").length;
    moreHead.style.display = visibleMore > 0 ? "" : "none";
  }
}

filterBtns.forEach((btn) => {
  btn.addEventListener("click", () => applyFilter(btn.dataset.filter));
});

// Spotlight & scroll reveal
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
  { threshold: 0.08 }
);
document.querySelectorAll(".reveal:not(.in-view)").forEach((el) => observer.observe(el));

if (detectInitialLang() === "en") {
  applyLang("en", false);
}
