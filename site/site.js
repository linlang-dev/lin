// Paths resolve from this module, including when Pages serves the site at /lin/.
export const release = "0.22.0";
export const org = "linlang-dev";
export const repo = `https://github.com/${org}/lin`;
export const pages = `https://${org}.github.io`;
const ps = `irm ${pages}/lin/install.ps1 | iex`;
const sh = `curl -fsSL ${pages}/lin/install.sh | sh`;
export const installers = {
  win: ps,
  bash: sh,
  nu: `^powershell.exe -NoProfile -Command '${ps}'`,
  unix: sh
};
export function installCommandsFor(version = "") {
  if (!version) return installers;
  const winCmd = `$env:LIN_VERSION = "${version}"; ${ps}`;
  const shCmd = `curl -fsSL ${pages}/lin/install.sh | LIN_VERSION=${version} sh`;
  return {
    win: winCmd,
    bash: shCmd,
    nu: `^powershell.exe -NoProfile -Command '${winCmd}'`,
    unix: shCmd
  };
}
export const siteUrl = path => new URL(path, import.meta.url).href;

// Lessons, examples and the in-browser compiler follow the same source tree.
// Pages publishes that API under dev/. A local `just docs` build is flat.
let apiRoot = siteUrl("./docs/");
let apiReady;
let symbols;

function prepareApi() {
  return apiReady ??= fetch(siteUrl("./docs/versions.json"))
    .then(response => response.ok ? response.json() : null)
    .then(manifest => {
      const dev = manifest?.versions?.find(version => version.dev || version.id === "dev");
      if (dev?.path) apiRoot = new URL(dev.path, apiRoot).href;
    })
    .catch(() => {}); // The unversioned build has no manifest.
}

export const docUrl = path => new URL(path, apiRoot).href;

export function apiSymbols() {
  return symbols ??= prepareApi().then(() => fetch(docUrl("symbols.json")))
    .then(response => response.ok ? response.json() : [])
    .catch(() => []);
}

export async function resolveDocLinks(container) {
  const links = container.querySelectorAll('a[href^="../docs/"]:not([href="../docs/index.html"])');
  if (!links.length) return;
  await prepareApi();
  for (const link of links) link.href = docUrl(link.getAttribute("href").slice("../docs/".length));
}
export const icon = name =>
  `<svg class="icon" aria-hidden="true"><use href="${siteUrl("assets/icons.svg")}#${name}"></use></svg>`;

export async function loadReleaseChannels() {
  const fallback = { stable: release, prerelease: null };
  if (location.protocol === "file:") return fallback;
  try {
    const res = await fetch(siteUrl("releases.json"));
    if (!res.ok) return fallback;
    const data = await res.json();
    return {
      stable: typeof data.stable === "string" && data.stable ? data.stable : release,
      prerelease: typeof data.prerelease === "string" && data.prerelease ? data.prerelease : null
    };
  } catch {
    return fallback;
  }
}

const root = document.documentElement;
const query = new URL(location.href).searchParams;
const languages = ["zh", "en"];

function preference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Private browsing */ }
}

export function setupInstaller(shellRoot, command) {
  const groups = [
    {
      label: "Windows",
      items: [
        { id: "win", label: "PowerShell" },
        { id: "bash", label: "Git Bash / MSYS2" },
        { id: "nu", label: "Nushell" }
      ]
    },
    {
      label: "Linux / macOS / WSL",
      items: [
        { id: "unix", label: "Bash / Zsh" }
      ]
    }
  ];
  const allItems = groups.flatMap(g => g.items);
  const trigger = shellRoot.querySelector("#shellBtn") || shellRoot.querySelector("button");
  const labelEl = shellRoot.querySelector("#shellLabel");
  const menu = shellRoot.querySelector("#shellMenu");

  let currentCommands = installers;
  const saved = preference("lin-site-shell");
  const fallback = /Windows/.test(navigator.userAgent) ? "win" : "unix";
  let selected = allItems.some(it => it.id === saved) ? saved : fallback;
  let focusedIdx = allItems.findIndex(it => it.id === selected);

  function renderMenu() {
    const activeItem = allItems.find(it => it.id === selected) || allItems[0];
    if (labelEl) labelEl.textContent = activeItem.label;
    if (!menu) return;
    let idx = 0;
    menu.innerHTML = groups.map(group => {
      const opts = group.items.map(item => {
        const i = idx++;
        return `<button class="preset-option${i === focusedIdx ? " is-focused" : ""}" type="button" role="option" aria-selected="${item.id === selected}" data-shell-id="${item.id}" data-idx="${i}">
          <span>${escapeHtml(item.label)}</span>
          <svg class="icon preset-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>
        </button>`;
      }).join("");
      return `<div class="preset-group"><div class="preset-group-label">${escapeHtml(group.label)}</div>${opts}</div>`;
    }).join("");
  }

  function applyCommand() {
    command.textContent = currentCommands[selected];
  }

  function openMenu() {
    if (!menu || !trigger) return;
    focusedIdx = Math.max(0, allItems.findIndex(it => it.id === selected));
    renderMenu();
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    menu.querySelector(`[data-idx="${focusedIdx}"]`)?.scrollIntoView({ block: "nearest" });
  }

  function closeMenu() {
    if (!menu || !trigger) return;
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  }

  function choose(id) {
    selected = id;
    remember("lin-site-shell", selected);
    closeMenu();
    renderMenu();
    applyCommand();
  }

  renderMenu();
  applyCommand();

  if (trigger && menu) {
    trigger.addEventListener("click", () => {
      if (menu.hidden) openMenu();
      else closeMenu();
    });
    menu.addEventListener("click", event => {
      const opt = event.target.closest("[data-shell-id]");
      if (opt) choose(opt.dataset.shellId);
    });
    trigger.addEventListener("keydown", event => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (menu.hidden) openMenu();
        else {
          const delta = event.key === "ArrowDown" ? 1 : -1;
          focusedIdx = (focusedIdx + delta + allItems.length) % allItems.length;
          renderMenu();
          menu.querySelector(`[data-idx="${focusedIdx}"]`)?.scrollIntoView({ block: "nearest" });
        }
      } else if (event.key === "Enter" || event.key === " ") {
        if (!menu.hidden) {
          event.preventDefault();
          choose(allItems[focusedIdx].id);
        }
      } else if (event.key === "Escape" && !menu.hidden) {
        event.preventDefault();
        closeMenu();
      }
    });
    document.addEventListener("click", event => {
      if (!menu.hidden && !shellRoot.contains(event.target)) closeMenu();
    });
  }

  return {
    setCommands(nextCommands) {
      currentCommands = nextCommands || installers;
      applyCommand();
    }
  };
}

let language = [query.get("lang"), preference("lin-site-lang")].find(l => languages.includes(l))
  ?? (navigator.language.startsWith("zh") ? "zh" : "en");

root.dataset.theme = preference("lin-doc-theme")
  ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
export const t = (zh, en) => language === "zh" ? zh : en;

const documentation = [
  ["start", "guide/index.html#getting-started", "快速开始", "Get started"],
  ["tour", "tour/index.html", "互动教程", "Tour"],
  ["playground", "#playground", "在线运行", "Playground"],
  ["guide", "guide/index.html", "使用手册", "Handbook"],
  ["spec", "spec/index.html", "语言规范", "Language specification"],
  ["docs", "docs/index.html", "API 文档", "API reference"]
];
const ecosystem = [
  ["libraries", "#libraries", "库与生态", "Libraries"],
  ["grove", "https://lin-community.github.io/grove/", "Grove 社区库", "Grove"],
  ["packages", "../packages/", "包索引", "Package index"],
  ["showcase", "showcase/index.html", "案例展示", "Showcase"],
  ["awesome", "https://github.com/lin-community/awesome-lin", "Awesome Lin", "Awesome Lin"]
];

function header(page) {
  const home = page === "home" ? "" : siteUrl("index.html");
  function link([id, path, zh, en]) {
    const href = path.startsWith("#") ? home + path : siteUrl(path);
    return `<a href="${href}" ${id === page ? 'aria-current="page"' : ""}>
      <span data-en="${en}">${zh}</span>${path.startsWith("https:") ? icon("external") : ""}
    </a>`;
  }
  function group(zh, en, links) {
    return `<details class="nav-group" name="siteNav">
      <summary><span data-en="${en}">${zh}</span>${icon("down")}</summary>
      <div class="nav-links">${links.map(link).join("")}</div>
    </details>`;
  }
  const nav = [
    group("文档", "Docs", documentation),
    link(["lin-spec", "lin-spec/index.html", "Lin Spec", "Lin Spec"]),
    link(["ai", "ai/index.html", "AI 协作", "AI tools"]),
    group("生态", "Ecosystem", ecosystem)
  ].join("");
  return `<div class="container header-inner">
    <a class="brand" href="${home || "#top"}">
      <img src="${siteUrl("assets/logo.svg")}" width="40" height="40" alt="">Lin
    </a>
    <button class="icon-button menu-toggle" type="button" aria-controls="navigation" aria-expanded="false">
      ${icon("menu")}${icon("close")}
    </button>
    <nav id="navigation">${nav}</nav>
    <div class="header-actions">
      <button id="langToggle" class="icon-button" type="button">${icon("globe")}<span></span></button>
      <button id="themeToggle" class="icon-button" type="button"></button>
      <a class="icon-button github" href="${repo}" aria-label="GitHub">${icon("github")}</a>
      <a class="button primary download-link" href="${home}#download">
        ${icon("download")}<span data-en="Download Lin">下载 Lin</span>
      </a>
    </div>
  </div>`;
}

function footer() {
  return `<div class="container footer-inner">
    <a class="footer-brand" href="#top"><img src="${siteUrl("assets/mascot.svg")}" width="44" height="44" alt="">
      <span>Lin · Apache-2.0</span>
    </a>
    <div class="footer-links">
      <a href="${repo}">GitHub</a>
      <a href="https://github.com/lin-community/awesome-lin" data-en="Awesome Lin">Awesome Lin</a>
      <a href="${siteUrl("guide/index.html")}" data-en="Handbook">使用手册</a>
      <a href="${siteUrl("lin-spec/index.html")}">Lin Spec</a>
      <a href="${siteUrl("spec/index.html")}" data-en="Language spec">语言规范</a>
      <a href="${repo}/blob/main/docs/roadmap.md" data-en="Roadmap">路线图</a>
      <a href="${repo}/releases" data-en="Releases">版本发布</a>
      <button type="button" data-copy="344360090"><span data-en="QQ group 344360090">QQ 群 344360090</span>${icon("copy")}</button>
    </div>
  </div>`;
}

function setupMenu() {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.getElementById("navigation");
  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
  const close = () => {
    toggle.setAttribute("aria-expanded", "false");
    for (const group of nav.querySelectorAll("details")) group.open = false;
  };
  toggle.addEventListener("click", () => {
    if (isOpen()) close();
    else toggle.setAttribute("aria-expanded", "true");
  });
  function dismiss(event) {
    if (toggle.contains(event.target)) return;
    if (!nav.contains(event.target) || (event.type === "click" && event.target.closest("a"))) {
      close();
      return;
    }
    for (const group of nav.querySelectorAll("details[open]")) {
      if (!group.contains(event.target)) group.open = false;
    }
  }
  document.addEventListener("click", dismiss);
  document.addEventListener("focusin", dismiss);
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const group = nav.querySelector("details[open]");
    if (group) {
      group.open = false;
      group.querySelector("summary").focus();
    } else if (isOpen()) {
      close();
      toggle.focus();
    }
  });
  matchMedia("(max-width: 960px)").addEventListener("change", close);
}

function setupCopy() {
  const notice = document.createElement("div");
  notice.className = "notice";
  notice.setAttribute("role", "status");
  document.body.append(notice);
  let timer;
  document.addEventListener("click", async event => {
    const button = event.target.closest("[data-copy], [data-copy-target]");
    if (!button) return;
    const source = document.getElementById(button.dataset.copyTarget);
    const text = button.dataset.copy ?? source.value ?? source.textContent;
    try {
      await navigator.clipboard.writeText(text);
      notice.textContent = t("已复制到剪贴板", "Copied to clipboard");
    } catch {
      notice.textContent = t("无法访问剪贴板，请手动复制", "Clipboard unavailable. Please copy manually.");
    }
    clearTimeout(timer);
    timer = setTimeout(() => { notice.textContent = ""; }, 1800);
  });
}

export function mountSite(page, render) {
  document.querySelector(".site-header").innerHTML = header(page);
  const footerEl = document.querySelector(".site-footer");
  if (footerEl) footerEl.innerHTML = footer();
  setupMenu();
  setupCopy();

  const theme = document.getElementById("themeToggle");
  const lang = document.getElementById("langToggle");
  const titleZh = document.title;
  const titleEn = document.querySelector("title").dataset.en;
  function syncTheme() {
    const dark = root.dataset.theme === "dark";
    theme.innerHTML = icon(dark ? "sun" : "moon");
    theme.setAttribute("aria-label", dark ? t("切换到浅色", "Use light theme") : t("切换到深色", "Use dark theme"));
  }
  function translate() {
    root.lang = t("zh-CN", "en");
    document.title = t(titleZh, titleEn);
    lang.querySelector("span").textContent = t("EN", "中文");
    lang.setAttribute("aria-label", t("Switch to English", "切换至中文"));
    document.getElementById("navigation").setAttribute("aria-label", t("主导航", "Main navigation"));
    document.querySelector(".menu-toggle").setAttribute("aria-label", t("导航菜单", "Navigation menu"));
    for (const element of document.querySelectorAll("body [data-en]")) {
      element.dataset.zh ??= element.textContent;
      element.textContent = t(element.dataset.zh, element.dataset.en);
    }
    syncTheme();
    render(language);
  }
  theme.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    remember("lin-doc-theme", root.dataset.theme);
    syncTheme();
  });
  lang.addEventListener("click", () => {
    language = t("en", "zh");
    remember("lin-site-lang", language);
    if (query.has("lang")) {
      const url = new URL(location.href);
      url.searchParams.set("lang", language);
      history.replaceState(null, "", url);
    }
    translate();
  });
  translate();
}

// Use the same tokenizer for editable examples and guide snippets. Escape source before adding markup.
// Section numbers are also used by the searchable keyword index in the specification.
export const keywordSections = {
  as: "5-3", asm: "10-4", box: "4-8", break: "8-4", const: "6-1", continue: "8-4",
  def: "6-3", defer: "8-6", else: "8-2", enum: "4-5", fixed: "9-3", for: "8-4",
  fun: "6-2", if: "8-2", import: "3-2", in: "8-4", internal: "3-4", is: "8-2",
  let: "6-1", match: "8-3", panic: "8-5", pub: "3-4", recover: "8-5", return: "8-5",
  select: "9-2", self: "3-6", spawn: "9-1", struct: "4-4", trait: "4-9", try: "5-4",
  unsafe: "10-1", var: "6-1"
};
// Include contextual words, the receiver type and boolean literals in editor hints.
export const linWordHints = [...Object.keys(keywordSections), "alias", "dyn", "where", "Self", "true", "false"];
const keywords = new Set(linWordHints);

export const isLinKeyword = word => keywords.has(word);

const asmRegisters = /^(?:\$(?:r(?:[0-9]|[12][0-9]|3[01])|zero|ra|tp|sp|a[0-7]|t[0-8]|u0|fp|s[0-8]|f(?:[0-9]|[12][0-9]|3[01])|vr(?:[0-9]|[12][0-9]|3[01])|xr(?:[0-9]|[12][0-9]|3[01]))|%?(?:r[abcd]x|e[abcd]x|[abcd][xlh]|r(?:si|di|bp|sp|ip)|e(?:si|di|bp|sp|ip)|(?:si|di|bp|sp)l?|r(?:8|9|1[0-5])[dwb]?|[xyz]mm(?:[0-9]|[12][0-9]|3[01])|k[0-7]|cr[02348]|dr[0-7]|[cdefgs]s|eflags|rflags|[xw](?:[0-9]|[12][0-9]|30)|xzr|wzr|sp|wsp|lr|fp|pc|[bhsdqv](?:[0-9]|[12][0-9]|3[01])(?:\.(?:16b|8b|8h|4h|4s|2s|2d|1d|1q|b|h|s|d))?|nzcv|fpsr|fpcr|zero|ra|gp|tp|t[0-6]|s(?:[0-9]|1[01])|a[0-7]|ft(?:[0-9]|1[01])|fs(?:[0-9]|1[01])|fa[0-7]|f(?:[0-9]|[12][0-9]|3[01])))$/;

const asmDirectives = /^\.(?:byte|hword|2byte|short|word|4byte|long|quad|8byte|dword|ascii|asciz|string|align|balign|p2align|globl|global|section|text|data|rodata|bss|intel_syntax|att_syntax|option|insn)$/;

export function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function spanTok(kind, text) {
  return `<span class="tok-${kind}">${escapeHtml(text)}</span>`;
}

function highlightAsmHeader(headerSrc) {
  const re = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"?|\.(?:Pure|NoReturn)\b|\b(?:var|out)\b|[A-Za-z_]\w*|[<>&"]/g;
  return headerSrc.replace(re, token => {
    if (token.startsWith("//") || token.startsWith("/*")) return spanTok("comment", token);
    if (token.startsWith('"')) return spanTok("string", token);
    if (token === ".Pure" || token === ".NoReturn") return spanTok("attribute", token);
    if (token === "var" || token === "out") return spanTok("keyword", token);
    if (/^[A-Za-z_]/.test(token)) return spanTok("interp", token);
    return escapeHtml(token);
  });
}

function highlightAsmBody(bodySrc) {
  const out = [];
  let expectMnemonic = true;
  const re = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"?|\$\{\s*[A-Za-z_]\w*\s*\}|\n|;|(?:[A-Za-z_.][A-Za-z0-9_.$]*|\d+):|\b\d+[bf]\b|\.[A-Za-z_][\w.]*|\$[A-Za-z0-9_]+|%[A-Za-z0-9_]+|#?-?(?:0[xX][0-9A-Fa-f_]+|0[bB][01_]+|0[oO][0-7_]+|\d+)\b|[A-Za-z_][\w.]*|[<>&"]/g;
  let last = 0;
  for (const m of bodySrc.matchAll(re)) {
    const idx = m.index;
    const tok = m[0];
    if (idx > last) out.push(escapeHtml(bodySrc.slice(last, idx)));
    last = idx + tok.length;
    if (tok === "\n" || tok === ";") {
      out.push(escapeHtml(tok));
      expectMnemonic = true;
    } else if (tok.startsWith("//") || tok.startsWith("/*")) {
      out.push(spanTok("comment", tok));
    } else if (tok.startsWith('"')) {
      out.push(spanTok("string", tok));
      expectMnemonic = false;
    } else if (tok.startsWith("${")) {
      const inner = tok.slice(2, -1);
      out.push(spanTok("keyword", "${") + spanTok("interp", inner) + spanTok("keyword", "}"));
      expectMnemonic = false;
    } else if (tok.endsWith(":")) {
      const head = tok.slice(0, -1);
      if (!expectMnemonic && asmRegisters.test(head)) {
        out.push(spanTok("register", head) + ":");
        expectMnemonic = false;
      } else if (expectMnemonic) {
        out.push(spanTok("label", head) + ":");
        expectMnemonic = true;
      } else {
        out.push(escapeHtml(tok));
        expectMnemonic = false;
      }
    } else if (/^\d+[bf]$/.test(tok)) {
      out.push(spanTok("label", tok));
      expectMnemonic = false;
    } else if (asmDirectives.test(tok)) {
      out.push(spanTok("directive", tok));
      expectMnemonic = false;
    } else if (expectMnemonic && /^[A-Za-z_]/.test(tok)) {
      out.push(spanTok("function", tok));
      expectMnemonic = false;
    } else if (asmRegisters.test(tok)) {
      out.push(spanTok("register", tok));
      expectMnemonic = false;
    } else if (/^#?-?\d/.test(tok) || tok.startsWith("#0") || tok.startsWith("#-")) {
      out.push(spanTok("number", tok));
      expectMnemonic = false;
    } else {
      out.push(escapeHtml(tok));
    }
  }
  if (last < bodySrc.length) out.push(escapeHtml(bodySrc.slice(last)));
  return out.join("");
}

function findMatchingDelim(src, openIdx, openCh, closeCh) {
  let depth = 1;
  let i = openIdx + 1;
  while (i < src.length && depth > 0) {
    const ch = src[i];
    if (ch === "/" && src[i + 1] === "/") {
      i += 2;
      while (i < src.length && src[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      while (i + 1 < src.length && !(src[i] === "*" && src[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    if (ch === '"') {
      i += 1;
      while (i < src.length) {
        if (src[i] === "\\") { i += 2; continue; }
        if (src[i] === '"') { i += 1; break; }
        i += 1;
      }
      continue;
    }
    if (ch === openCh) depth += 1;
    else if (ch === closeCh) depth -= 1;
    i += 1;
  }
  return depth === 0 ? i - 1 : -1;
}

const specKeywords = new Set([...keywords, "spec", "module", "policy", "forbid", "domain",
  "requires", "ensures", "invariant", "examples", "machine", "transition", "initial", "terminal",
  "gen", "helper", "allow", "call", "read", "write", "verify", "mode", "unwind", "explore",
  "maxDepth", "deadlockFree", "state", "init", "prove", "auto", "test"]);

export function highlightSpec(source) {
  return highlightNormalLin(source, specKeywords);
}

function highlightNonStringLin(chunk, words) {
  const tokens = /`[^`\r\n]+`|@[a-zA-Z_][\w:]*|\b0[xX][0-9A-Fa-f_]+(?:\.[0-9A-Fa-f_]+)?(?:[pP][+-]?[0-9_]+)?[A-Za-z0-9]*|\b\d[\w.]*|[a-zA-Z_]\w*|->|=>|<-|[<>&]/g;
  let out = "";
  let last = 0;
  for (const m of chunk.matchAll(tokens)) {
    const idx = m.index;
    const token = m[0];
    if (idx > last) out += escapeHtml(chunk.slice(last, idx));
    last = idx + token.length;
    if (token.startsWith("`")) out += escapeHtml(token);
    else if (token.startsWith("@")) out += spanTok("attribute", token);
    else if (/^\d/.test(token)) out += spanTok("number", token);
    else if (words.has(token)) out += spanTok("keyword", token);
    else if (chunk[idx + token.length] === "(") out += spanTok("function", token);
    else if (/^[A-Z]/.test(token)) out += spanTok("type", token);
    else out += escapeHtml(token);
  }
  if (last < chunk.length) out += escapeHtml(chunk.slice(last));
  return out;
}

function matchHashes(src, pos, count) {
  if (pos + count > src.length) return false;
  for (let k = 0; k < count; k += 1) {
    if (src[pos + k] !== "#") return false;
  }
  return true;
}

function scanAndHighlightString(source, startIdx) {
  const n = source.length;
  let pos = startIdx;
  let isByte = false;
  if (source[pos] === "b" && (source[pos + 1] === '"' || source[pos + 1] === "#")) {
    isByte = true;
    pos += 1;
  }
  let hashes = 0;
  while (pos + hashes < n && source[pos + hashes] === "#") hashes += 1;
  if (pos + hashes >= n || source[pos + hashes] !== '"') return null;

  pos += hashes;
  const isTriple = !isByte && source[pos + 1] === '"' && source[pos + 2] === '"';
  pos += isTriple ? 3 : 1;

  let out = "";
  let segStart = startIdx;

  while (pos < n) {
    const ch = source[pos];

    // Escape sequence: `\` + `hashes` `#` + next char
    if (ch === "\\" && matchHashes(source, pos + 1, hashes)) {
      pos += 1 + hashes;
      if (pos < n) pos += 1;
      continue;
    }

    // Closing delimiter
    if (isTriple) {
      if (ch === '"' && source[pos + 1] === '"' && source[pos + 2] === '"' && matchHashes(source, pos + 3, hashes)) {
        pos += 3 + hashes;
        out += spanTok("string", source.slice(segStart, pos));
        return { html: out, end: pos };
      }
    } else if (ch === '"' && matchHashes(source, pos + 1, hashes)) {
      pos += 1 + hashes;
      out += spanTok("string", source.slice(segStart, pos));
      return { html: out, end: pos };
    } else if (hashes === 0 && ch === "\n") {
      // Unterminated single-line string ends at newline while typing.
      out += spanTok("string", source.slice(segStart, pos));
      return { html: out, end: pos };
    }

    // String interpolation: `$` + `hashes` `#` + `{expr}` (non-byte strings only)
    if (!isByte && ch === "$" && matchHashes(source, pos + 1, hashes) && source[pos + 1 + hashes] === "{") {
      const openBrace = pos + 1 + hashes;
      const closeBrace = findMatchingDelim(source, openBrace, "{", "}");
      if (closeBrace >= 0) {
        if (pos > segStart) out += spanTok("string", source.slice(segStart, pos));
        out += spanTok("interp", source.slice(pos, openBrace + 1));
        out += highlightNormalLin(source.slice(openBrace + 1, closeBrace));
        out += spanTok("interp", "}");
        pos = closeBrace + 1;
        segStart = pos;
        continue;
      }
    }

    pos += 1;
  }

  out += spanTok("string", source.slice(segStart, pos));
  return { html: out, end: pos };
}

function highlightNormalLin(source, words = keywords) {
  const n = source.length;
  let out = "";
  let plainStart = 0;
  let i = 0;

  const flushPlain = end => {
    if (end > plainStart) out += highlightNonStringLin(source.slice(plainStart, end), words);
  };

  while (i < n) {
    const ch = source[i];

    // Line comment
    if (ch === "/" && source[i + 1] === "/") {
      flushPlain(i);
      let end = i + 2;
      while (end < n && source[end] !== "\n") end += 1;
      out += spanTok("comment", source.slice(i, end));
      i = end;
      plainStart = i;
      continue;
    }

    // Block comment
    if (ch === "/" && source[i + 1] === "*") {
      flushPlain(i);
      let end = i + 2;
      while (end + 1 < n && !(source[end] === "*" && source[end + 1] === "/")) end += 1;
      end = end + 1 < n ? end + 2 : n;
      out += spanTok("comment", source.slice(i, end));
      i = end;
      plainStart = i;
      continue;
    }

    // Char or byte literal
    if (ch === "'" || (ch === "b" && source[i + 1] === "'" && (i === 0 || !/[A-Za-z0-9_]/.test(source[i - 1])))) {
      flushPlain(i);
      let end = ch === "b" ? i + 2 : i + 1;
      while (end < n && source[end] !== "\n") {
        if (source[end] === "\\") { end += 2; continue; }
        end += 1;
        if (source[end - 1] === "'") break;
      }
      out += spanTok("string", source.slice(i, end));
      i = end;
      plainStart = i;
      continue;
    }

    // String, raw string, triple-quoted string, or byte string
    if (
      ch === '"' ||
      ch === "#" ||
      (ch === "b" && (source[i + 1] === '"' || source[i + 1] === "#") && (i === 0 || !/[A-Za-z0-9_]/.test(source[i - 1])))
    ) {
      const str = scanAndHighlightString(source, i);
      if (str) {
        flushPlain(i);
        out += str.html;
        i = str.end;
        plainStart = i;
        continue;
      }
    }

    i += 1;
  }

  flushPlain(n);
  return out;
}

export function highlightLin(source) {
  if (!/\basm\b/.test(source)) return highlightNormalLin(source);
  const out = [];
  const skipRe = /`[^`\r\n]+`|\/\/[^\n]*|\/\*[\s\S]*?\*\/|#+"""[\s\S]*?"""#+|"""[\s\S]*?"""|b?#+"[\s\S]*?"#+|b?"(?:\\.|[^"\\\n])*"?|b?'(?:\\.|[^'\\\n])*'?|\basm\b/g;
  let emitPos = 0;
  let scanPos = 0;
  while (scanPos < source.length) {
    skipRe.lastIndex = scanPos;
    const m = skipRe.exec(source);
    if (!m) break;
    if (m[0] !== "asm") {
      scanPos = m.index + m[0].length;
      continue;
    }
    const asmIdx = m.index;
    let cur = asmIdx + 3;
    while (cur < source.length && /\s/.test(source[cur])) cur += 1;
    let hdrOpen = -1;
    let hdrClose = -1;
    if (source[cur] === "(") {
      hdrOpen = cur;
      hdrClose = findMatchingDelim(source, hdrOpen, "(", ")");
      if (hdrClose < 0) {
        scanPos = cur + 1;
        continue;
      }
      cur = hdrClose + 1;
      while (cur < source.length && /\s/.test(source[cur])) cur += 1;
    }
    if (source[cur] !== "{") {
      if (hdrOpen >= 0) {
        out.push(highlightNormalLin(source.slice(emitPos, asmIdx)));
        out.push(spanTok("keyword", "asm"));
        out.push(escapeHtml(source.slice(asmIdx + 3, hdrOpen + 1)));
        out.push(highlightAsmHeader(source.slice(hdrOpen + 1, hdrClose)));
        out.push(")");
        emitPos = hdrClose + 1;
        scanPos = emitPos;
        continue;
      }
      scanPos = asmIdx + 3;
      continue;
    }
    const bodyOpen = cur;
    const bodyClose = findMatchingDelim(source, bodyOpen, "{", "}");
    if (bodyClose < 0) {
      scanPos = bodyOpen + 1;
      continue;
    }
    out.push(highlightNormalLin(source.slice(emitPos, asmIdx)));
    out.push(spanTok("keyword", "asm"));
    if (hdrOpen >= 0) {
      out.push(escapeHtml(source.slice(asmIdx + 3, hdrOpen + 1)));
      out.push(highlightAsmHeader(source.slice(hdrOpen + 1, hdrClose)));
      out.push(")");
      out.push(escapeHtml(source.slice(hdrClose + 1, bodyOpen + 1)));
    } else {
      out.push(escapeHtml(source.slice(asmIdx + 3, bodyOpen + 1)));
    }
    out.push(highlightAsmBody(source.slice(bodyOpen + 1, bodyClose)));
    out.push("}");
    emitPos = bodyClose + 1;
    scanPos = emitPos;
  }
  if (emitPos < source.length) out.push(highlightNormalLin(source.slice(emitPos)));
  return out.join("");
}
