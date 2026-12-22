// Paths resolve from this module, including when Pages serves the site at /lin/.
export const release = "0.20.0";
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
export const siteUrl = path => new URL(path, import.meta.url).href;
export const icon = name =>
  `<svg class="icon" aria-hidden="true"><use href="${siteUrl("assets/icons.svg")}#${name}"></use></svg>`;

const root = document.documentElement;
const query = new URL(location.href).searchParams;
const languages = ["zh", "en"];

function preference(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* Private browsing */ }
}

export function setupInstaller(shell, command) {
  const saved = preference("lin-site-shell");
  const fallback = /Windows/.test(navigator.userAgent) ? "win" : "unix";
  shell.value = [...shell.options].some(option => option.value === saved) ? saved : fallback;
  command.textContent = installers[shell.value];
  shell.addEventListener("change", () => {
    remember("lin-site-shell", shell.value);
    command.textContent = installers[shell.value];
  });
}

let language = [query.get("lang"), preference("lin-site-lang")].find(l => languages.includes(l))
  ?? (navigator.language.startsWith("zh") ? "zh" : "en");

root.dataset.theme = preference("lin-doc-theme")
  ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
export const t = (zh, en) => language === "zh" ? zh : en;

const links = [
  ["guide", "guide/index.html", "使用手册", "Guide"],
  ["spec", "spec/index.html", "语言规范", "Spec"],
  ["docs", "docs/index.html", "API 文档", "API Docs"],
  ["playground", "index.html#playground", "在线运行", "Playground"],
  ["showcase", "showcase/index.html", "案例展示", "Showcase"],
  ["packages", "../packages/", "包索引", "Packages"],
];

function header(page) {
  const home = page === "home" ? "" : siteUrl("index.html");
  const nav = links.map(([id, path, zh, en]) => {
    const href = id === "playground" ? home + "#playground" : siteUrl(path);
    return `<a href="${href}" ${id === page ? 'aria-current="page"' : ""}>
      <span data-en="${en}">${zh}</span>
    </a>`;
  }).join("");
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
      <a class="button download-link" href="${home}#download">
        ${icon("download")}<span data-en="Download">下载 Lin</span>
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
      <a href="${siteUrl("spec/index.html")}" data-en="Language spec">语言规范</a>
      <a href="${repo}/blob/main/docs/roadmap.md" data-en="Roadmap">路线图</a>
      <a href="${repo}/releases" data-en="Releases">版本发布</a>
      <button type="button" data-copy="344360090"><span data-en="QQ group 344360090">QQ 群 344360090</span>${icon("copy")}</button>
    </div>
  </div>`;
}

function setupMenu() {
  const menu = document.querySelector(".site-header");
  const toggle = menu.querySelector(".menu-toggle");
  const nav = document.getElementById("navigation");
  const isOpen = () => toggle.getAttribute("aria-expanded") === "true";
  const close = () => toggle.setAttribute("aria-expanded", "false");
  toggle.addEventListener("click", () => toggle.setAttribute("aria-expanded", String(!isOpen())));
  document.addEventListener("click", e => {
    if (!toggle.contains(e.target)) close();
  });
  document.addEventListener("focusin", e => {
    if (e.target !== toggle && !nav.contains(e.target)) close();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && isOpen()) {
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
  document.querySelector(".site-footer").innerHTML = footer();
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
const keywords = new Set((
  "fun struct enum trait def type const let var pub internal import as if else for in match " +
  "select return break continue defer spawn box fixed unsafe panic recover try where self Self dyn asm true false"
).split(" "));

export function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function highlightLin(source) {
  const tokens = /\/\/[^\n]*|"(?:\\.|[^"\\\n])*"?|@[a-zA-Z_][\w:]*|\b\d[\w.]*|[a-zA-Z_]\w*|->|=>|<-|[<>&]/g;
  return source.replace(tokens, (token, index) => {
    let kind;
    if (token.startsWith("//")) kind = "comment";
    else if (token.startsWith('"')) kind = "string";
    else if (token.startsWith("@")) kind = "attribute";
    else if (/^\d/.test(token)) kind = "number";
    else if (keywords.has(token)) kind = "keyword";
    else if (source[index + token.length] === "(") kind = "function";
    else if (/^[A-Z]/.test(token)) kind = "type";
    else return escapeHtml(token);
    return `<span class="tok-${kind}">${escapeHtml(token)}</span>`;
  });
}
