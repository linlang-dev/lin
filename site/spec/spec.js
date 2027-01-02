import { mountSite, repo, icon, t, escapeHtml, highlightLin, highlightSpec, keywordSections } from "../site.js";
import { revealLink, searchEntry, showResults, specHeadingId } from "../document-nav.js";

const content = document.getElementById("specContent");
const chaptersList = document.getElementById("chapters");
const chapterNav = document.getElementById("chapterNav");
const chapterDrawer = document.getElementById("chapterDrawer");
const toc = document.getElementById("toc");
const search = document.getElementById("searchDialog");
const input = document.getElementById("searchInput");
const results = document.getElementById("searchResults");
const versionPicker = document.getElementById("versionPicker");
const versionBtn = document.getElementById("versionBtn");
const versionLabel = document.getElementById("versionLabel");
const versionMenu = document.getElementById("versionMenu");
let focusedVerIdx = 0;

const cache = new Map();
const defaultVersions = [{ id: "dev", label: "dev", langs: ["zh", "en"] }];
const requestedVersion = new URL(location.href).searchParams.get("v");
let versionsLoaded = null;
let versions = defaultVersions;
let currentVersion = requestedVersion || "dev";

const SEMVER_RE = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

function isDevVersion(v) {
  if (!v) return false;
  if (v.dev || v.id === "dev") return true;
  return /-dev(?:$|[.+])/i.test(String(v.id || "")) || /-dev(?:$|[.+])/i.test(String(v.label || ""));
}

function parseSemver(raw) {
  const m = SEMVER_RE.exec(String(raw || "").trim());
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    pre: m[4] ? m[4].split(".") : []
  };
}

function cmpPreIdent(a, b) {
  if (a === b) return 0;
  const na = /^\d+$/.test(a);
  const nb = /^\d+$/.test(b);
  if (na && nb) return Number(a) - Number(b);
  if (na !== nb) return na ? -1 : 1;
  return a < b ? -1 : 1;
}

function cmpSemverAsc(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (!a.pre.length && b.pre.length) return 1;
  if (a.pre.length && !b.pre.length) return -1;
  const n = Math.min(a.pre.length, b.pre.length);
  for (let i = 0; i < n; i++) {
    const c = cmpPreIdent(a.pre[i], b.pre[i]);
    if (c !== 0) return c;
  }
  return a.pre.length - b.pre.length;
}

function sortVersions(list) {
  return [...list].sort((a, b) => {
    const da = isDevVersion(a);
    const db = isDevVersion(b);
    if (da !== db) return da ? -1 : 1;
    const pa = parseSemver(a?.id) || parseSemver(a?.label);
    const pb = parseSemver(b?.id) || parseSemver(b?.label);
    if (pa && pb) return cmpSemverAsc(pb, pa);
    if (pa !== pb) return pa ? -1 : 1;
    const la = String(a?.label || a?.id || "");
    const lb = String(b?.label || b?.id || "");
    return lb.localeCompare(la);
  });
}

function latestVersionEntry() {
  return versions.find(v => v.latest)
    || versions.find(v => !isDevVersion(v) && !v.prerelease)
    || versions[0];
}

// The handbook and Playground follow main. Release snapshots stay addressable via ?v=.
function defaultVersionId() {
  return versions.find(v => v.id === "dev")?.id ?? latestVersionEntry()?.id;
}

let lang = "zh";
let effectiveLang = "zh";
let headings = [];
let sections = [];
let activeChapterId = null;
let searchIndex = null;
let selection = 0;

function highlightEbnf(source) {
  const tokens = /(\(\*.*?\*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|::=|->|[A-Za-z_][\w-]*|[=|\[\]{}(),;.*+?])/g;
  const renderPart = part => {
    let out = "";
    let last = 0;
    for (const match of part.matchAll(tokens)) {
      if (match.index > last) out += escapeHtml(part.slice(last, match.index));
      const m = match[0];
      const safe = escapeHtml(m);
      if (m.startsWith("(*")) out += `<span class="tok-ebnf-comment">${safe}</span>`;
      else if (m.startsWith('"') || m.startsWith("'")) out += `<span class="tok-ebnf-term">${safe}</span>`;
      else if (/^[A-Za-z_]/.test(m)) out += `<span class="tok-ebnf-ref">${safe}</span>`;
      else out += `<span class="tok-ebnf-op">${safe}</span>`;
      last = match.index + m.length;
    }
    if (last < part.length) out += escapeHtml(part.slice(last));
    return out;
  };
  return source.split("\n").map(line => {
    const eqIdx = line.indexOf("=");
    const isRule = eqIdx > 0 && /^[A-Za-z_][\w-]*\s*$/.test(line.slice(0, eqIdx));
    if (isRule) {
      return `<span class="tok-ebnf-lhs">${escapeHtml(line.slice(0, eqIdx))}</span>${renderPart(line.slice(eqIdx))}`;
    }
    return renderPart(line);
  }).join("\n");
}

function resolveHref(raw) {
  if (/^(https?:|mailto:|#)/i.test(raw)) return raw;
  if (/^[a-z0-9_.-]+\.md(?:#.*)?$/i.test(raw)) {
    const defaultId = defaultVersionId();
    const vParam = currentVersion === defaultId ? "" : `&v=${encodeURIComponent(currentVersion)}`;
    if (raw === "spec.en.md") return `?lang=en${vParam}`;
    if (raw === "spec.md") return `?lang=zh${vParam}`;
    return `${repo}/blob/main/docs/${raw}`;
  }
  return "#";
}

function renderInline(text) {
  const codeSpans = [];
  let s = text.replace(/``(.+?)``|`([^`]+)`/g, (_, quoted, single) => {
    const code = quoted === undefined ? single : quoted.trim();
    const idx = codeSpans.length;
    codeSpans.push(`<code>${escapeHtml(code)}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  s = escapeHtml(s);
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const rawHref = href.trim().replaceAll("&amp;", "&");
    const target = resolveHref(rawHref);
    const ext = /^https?:/i.test(target) ? ' target="_blank" rel="noopener"' : "";
    return `<a href="${escapeHtml(target)}"${ext}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "<em>$1</em>");
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSpans[Number(idx)]);
  return s;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  const cells = [];
  let cur = "";
  let inCode = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && i + 1 < trimmed.length && trimmed[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (ch === "`") {
      inCode = !inCode;
      cur += ch;
    } else if (ch === "|" && !inCode) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isTableSep(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function parseAlignments(line) {
  return splitTableRow(line).map(cell => {
    if (cell.startsWith(":") && cell.endsWith(":")) return "center";
    if (cell.endsWith(":")) return "right";
    return "left";
  });
}

function parseMarkdown(md) {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  const usedIds = new Set();
  const parsedHeadings = [];
  let codeCounter = 0;
  let i = 0;
  let docTitle = "";

  const isBlockStart = idx => {
    if (idx >= lines.length) return true;
    const l = lines[idx];
    return /^\s*$/.test(l)
      || /^#{1,4}\s+/.test(l)
      || /^```/.test(l)
      || /^>\s?/.test(l)
      || /^(?:---|\*\*\*|___)\s*$/.test(l)
      || /^\s*[-*]\s+/.test(l)
      || /^\s*\d+\.\s+/.test(l)
      || (l.includes("|") && idx + 1 < lines.length && isTableSep(lines[idx + 1]));
  };

  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*$/.test(line)) { i++; continue; }

    // Fenced code block
    const fence = line.match(/^```([\w-]*)\s*$/);
    if (fence) {
      const codeLang = fence[1].toLowerCase();
      const buf = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        buf.push(lines[i++]);
      }
      if (i < lines.length) i++;
      const src = buf.join("\n");
      const id = `spec-code-${codeCounter++}`;
      let body;
      if (codeLang === "lin") body = highlightLin(src);
      else if (codeLang === "lins") body = highlightSpec(src);
      else if (codeLang === "ebnf") body = highlightEbnf(src);
      else body = escapeHtml(src);
      const keywordList = codeLang === "text" && parsedHeadings.at(-1)?.id === "sec-2-4";
      const label = keywordList ? t("关键字索引", "Keyword index") : codeLang || "text";
      out.push(`<div class="code-card${keywordList ? " keyword-index" : ""}">
        <div class="code-header">
          <span>${escapeHtml(label)}</span>
          <button type="button" data-copy-target="${id}">${icon("copy")}${t("复制", "Copy")}</button>
        </div>
        <pre tabindex="0"><code id="${id}">${body}</code></pre>
      </div>`);
      continue;
    }

    // Horizontal rule
    if (/^(?:---|\*\*\*|___)\s*$/.test(line)) {
      out.push("<hr>");
      i++;
      continue;
    }

    // Heading
    const hm = line.match(/^(#{1,4})\s+(.+?)\s*#*\s*$/);
    if (hm) {
      const level = hm[1].length;
      const raw = hm[2];
      const plain = raw.replace(/`([^`]+)`/g, "$1").trim();
      if (level === 1) {
        docTitle = plain;
        const gitRef = currentVersion === "dev" ? "main" : currentVersion;
        const srcFile = effectiveLang === "zh" ? "docs/spec.md" : "docs/spec.en.md";
        const entry = versions.find(v => v.id === currentVersion);
        const latest = latestVersionEntry();
        const alternate = currentVersion === "dev" ? latest : versions.find(v => v.id === "dev");
        const switchLabel = alternate?.id === "dev"
          ? t("查看主干规范", "View main branch")
          : t("查看稳定版", "View stable") + " " + (alternate?.label ?? "");
        const swap = alternate && alternate.id !== currentVersion
          ? `<button type="button" data-switch-version="${escapeHtml(alternate.id)}">${escapeHtml(switchLabel)}</button>`
          : "";
        const version = entry ? versionOptionText(entry) : currentVersion;
        out.push(`<p class="eyebrow">${t("语言参考", "Language reference")} · ${escapeHtml(version)}</p>`);
        out.push(`<h1 id="top-title">${renderInline(raw)}</h1>`);
        out.push(`<div class="spec-meta">
          <a href="${repo}/blob/${encodeURIComponent(gitRef)}/${srcFile}" target="_blank" rel="noopener">${t("查看源文件", "View source")}</a>
          <a href="../guide/index.html?lang=${lang}">${t("使用手册", "Handbook")}</a>
          ${swap}
        </div>`);
        if (effectiveLang !== lang) {
          out.push(`<p class="callout">${t(
            "该版本暂无中文版，已回退显示英文版。",
            "This version is only available in Chinese."
          )}</p>`);
        }
      } else {
        const id = specHeadingId(raw, usedIds);
        parsedHeadings.push({ level, id, text: plain, html: renderInline(raw) });
        out.push(`<h${level} id="${id}">${renderInline(raw)}<a class="heading-anchor" href="#${id}" aria-label="${escapeHtml(plain)}">#</a></h${level}>`);
      }
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      const qLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      const paras = qLines.join("\n").split(/\n\s*\n/).map(p => `<p>${renderInline(p.replace(/\n/g, " "))}</p>`).join("");
      out.push(`<div class="callout">${paras}</div>`);
      continue;
    }

    // Table
    if (line.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const headers = splitTableRow(line);
      const aligns = parseAlignments(lines[i + 1]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes("|") && !/^\s*$/.test(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const styleFor = idx => aligns[idx] && aligns[idx] !== "left" ? ` style="text-align:${aligns[idx]}"` : "";
      out.push(`<div class="table-scroll" tabindex="0"><table>
        <thead><tr>${headers.map((c, idx) => `<th scope="col"${styleFor(idx)}>${renderInline(c)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map(r => `<tr>${headers.map((_, idx) => `<td${styleFor(idx)}>${renderInline(r[idx] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div>`);
      continue;
    }

    // List (supports nested indentation)
    const listMatch = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (listMatch) {
      const stack = [];
      const openList = (indent, ordered) => {
        const tag = ordered ? "ol" : "ul";
        out.push(`<${tag}>`);
        stack.push({ indent, tag, hasOpenLi: false });
      };
      const closeTop = () => {
        const top = stack.pop();
        if (top.hasOpenLi) out.push("</li>");
        out.push(`</${top.tag}>`);
      };
      while (i < lines.length) {
        const lm = lines[i].match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
        if (lm) {
          const indent = lm[1].length;
          const ordered = /\d+\./.test(lm[2]);
          const itemText = lm[3];
          while (stack.length && indent < stack[stack.length - 1].indent) closeTop();
          if (!stack.length || indent > stack[stack.length - 1].indent) {
            openList(indent, ordered);
          } else {
            const top = stack[stack.length - 1];
            if (top.tag !== (ordered ? "ol" : "ul")) {
              closeTop();
              openList(indent, ordered);
            } else if (top.hasOpenLi) {
              out.push("</li>");
            }
          }
          out.push(`<li>${renderInline(itemText)}`);
          stack[stack.length - 1].hasOpenLi = true;
          i++;
        } else if (/^\s+\S/.test(lines[i]) && stack.length) {
          out.push(" " + renderInline(lines[i].trim()));
          i++;
        } else {
          break;
        }
      }
      while (stack.length) closeTop();
      continue;
    }

    // Paragraph
    const pLines = [];
    while (!isBlockStart(i)) {
      pLines.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${renderInline(pLines.join(" "))}</p>`);
  }

  return { html: out.join("\n"), headings: parsedHeadings, title: docTitle };
}

async function loadVersions() {
  if (!versionsLoaded) {
    versionsLoaded = (async () => {
      try {
        const res = await fetch(new URL("./versions.json", import.meta.url));
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.versions) && data.versions.length) {
            versions = sortVersions(data.versions);
          }
        }
      } catch { /* keep default single dev version in local preview */ }
      const defaultId = defaultVersionId();
      if (requestedVersion && versions.some(v => v.id === requestedVersion)) {
        currentVersion = requestedVersion;
      } else {
        currentVersion = defaultId;
      }
      syncVersionSelect();
    })();
  }
  return versionsLoaded;
}

function versionOptionText(v) {
  const latestId = latestVersionEntry()?.id;
  if (v.id === latestId && v.id !== "dev") return `${v.label} (${t("稳定版", "latest")})`;
  if (v.prerelease) return `${v.label} (${t("预发布", "pre")})`;
  if (v.id === "dev" || v.dev) {
    const branch = t("主干", "main");
    return v.label === "dev" ? branch : `${v.label} (${branch})`;
  }
  return v.label;
}

function renderVersionMenu() {
  const active = versions.find(v => v.id === currentVersion) || versions[0];
  if (versionLabel && active) versionLabel.textContent = versionOptionText(active);
  if (!versionMenu) return;
  versionMenu.innerHTML = versions.map((v, i) => `
    <button class="preset-option${i === focusedVerIdx ? " is-focused" : ""}" type="button" role="option" aria-selected="${v.id === currentVersion}" data-ver-id="${escapeHtml(v.id)}" data-idx="${i}">
      <span>${escapeHtml(versionOptionText(v))}</span>
      <svg class="icon preset-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>
    </button>
  `).join("");
}

function openVersionMenu() {
  if (!versionMenu || !versionBtn) return;
  focusedVerIdx = Math.max(0, versions.findIndex(v => v.id === currentVersion));
  renderVersionMenu();
  versionMenu.hidden = false;
  versionBtn.setAttribute("aria-expanded", "true");
  revealLink(versionMenu.querySelector(`[data-idx="${focusedVerIdx}"]`), versionMenu, 4);
}

function closeVersionMenu() {
  if (!versionMenu || !versionBtn) return;
  versionMenu.hidden = true;
  versionBtn.setAttribute("aria-expanded", "false");
}

function syncVersionSelect() {
  if (versions.length <= 1) {
    versionPicker.hidden = true;
    return;
  }
  focusedVerIdx = Math.max(0, versions.findIndex(v => v.id === currentVersion));
  renderVersionMenu();
  versionPicker.hidden = false;
}

function setVersion(versionId) {
  if (!versions.some(v => v.id === versionId) || versionId === currentVersion) return;
  currentVersion = versionId;
  const defaultId = defaultVersionId();
  const url = new URL(location.href);
  if (versionId === defaultId) url.searchParams.delete("v");
  else url.searchParams.set("v", versionId);
  history.replaceState(null, "", url);
  syncVersionSelect();
  render(lang);
}

async function loadSpec(language, versionId) {
  const entry = versions.find(v => v.id === versionId) ?? defaultVersions[0];
  const resolvedLang = entry.langs.includes(language) ? language : entry.langs[0];
  const key = `${versionId}:${resolvedLang}`;
  if (cache.has(key)) return { md: cache.get(key), resolvedLang };
  const candidates = versionId === "dev"
    ? (resolvedLang === "zh" ? ["./spec.zh-CN.md", "../../docs/spec.md"] : ["./spec.en.md", "../../docs/spec.en.md"])
    : [`./versions/${encodeURIComponent(versionId)}/spec.${resolvedLang === "zh" ? "zh-CN" : "en"}.md`];
  for (const rel of candidates) {
    try {
      const res = await fetch(new URL(rel, import.meta.url));
      if (res.ok) {
        const text = await res.text();
        cache.set(key, text);
        return { md: text, resolvedLang };
      }
    } catch { /* try next */ }
  }
  throw new Error("Spec markdown not found");
}

// Derive stable deep links from the symbols present in the selected edition.
function indexSymbols() {
  // Use the active edition's words. Older releases have a different reserved set.
  const list = content.querySelector(".keyword-index code");
  if (list) {
    const words = list.textContent.trim().split(/\s+/);
    list.replaceChildren();
    for (const word of words) {
      const id = "sec-" + keywordSections[word];
      const target = document.getElementById(id);
      const item = document.createElement(target ? "a" : "span");
      item.textContent = word;
      if (target) {
        item.href = "#" + id;
        item.title = target.textContent.replace(/#$/, "").trim();
      }
      if (list.childNodes.length) list.append(" ");
      list.append(item);
    }
  }

  const addLink = (node, id, label) => {
    if (document.getElementById(id)) return;
    node.id = id;
    node.dataset.symbol = label;
    const link = document.createElement("a");
    link.href = "#" + id;
    link.className = "symbol-link";
    const name = node.cells?.[0] || node;
    link.append(...name.childNodes);
    name.append(link);
  };
  for (const row of content.querySelectorAll("tbody tr")) {
    const name = row.cells[0].textContent.trim();
    if (/^[A-Z]{2,5}\d{3}$/.test(name)) {
      addLink(row, "diag-" + name.toLowerCase(), name);
      row.closest("table").classList.add("diagnostics");
    } else {
      const symbol = name.match(/^(@[\w.]+|BuildTarget\.\w+)(?:\(.*\))?$/)?.[1];
      if (symbol) addLink(row, "ref-" + symbol.replace(/^@/, "").toLowerCase().replaceAll(".", "-"), symbol);
    }
  }
  // The grammar appendix repeats productions introduced in earlier chapters.
  // Prefer the consolidated definition when both are available.
  for (const rule of Array.from(content.querySelectorAll(".tok-ebnf-lhs")).reverse()) {
    const name = rule.textContent.trim();
    addLink(rule, "grammar-" + name.toLowerCase(), name);
  }
  for (const ref of content.querySelectorAll(".tok-ebnf-ref")) {
    const id = "grammar-" + ref.textContent.toLowerCase();
    const definition = document.getElementById(id);
    if (definition?.dataset.symbol !== ref.textContent) {
      ref.replaceWith(ref.textContent);
      continue;
    }
    const link = document.createElement("a");
    link.href = "#" + id;
    link.className = "grammar-ref";
    link.textContent = ref.textContent;
    ref.replaceWith(link);
  }
}

function buildNav() {
  const chapters = headings.filter(h => h.level === 2);
  const shortcuts = [
    ["2", t("词法", "Tokens")], ["4", t("类型", "Types")],
    ["7", t("表达式", "Expressions")], ["11-2", t("注解", "Attributes")],
    ["appendix-a", "EBNF"], ["appendix-b", t("诊断码", "Diagnostics")],
    ["appendix-c", t("程序规约", "Lin Spec")]
  ].filter(([id]) => document.getElementById("sec-" + id));
  content.querySelector(".spec-meta")?.insertAdjacentHTML("afterend", `
    <nav class="guide-start" aria-label="${t("快速查阅", "Quick reference")}">
      ${shortcuts.map(([id, label]) => `<a href="#sec-${id}">${label}</a>`).join("")}
    </nav>`);
  let current;
  for (const h of headings) {
    if (h.level === 2) {
      current = h;
      current.subs = [];
    } else if (h.level === 3 && current) {
      current.subs.push(`<a href="#${h.id}">${h.html}</a>`);
    }
  }
  chaptersList.innerHTML = chapters.map(h => {
    const m = h.text.match(/^(\d+|(?:附录|Appendix)\s+[A-Z])[\s.．:：]*(.*)$/i);
    const num = m ? m[1].replace(/^(?:附录|Appendix)\s+/i, "") : "";
    const label = m && m[2] ? m[2] : h.text;
    if (h.subs.length) {
      document.getElementById(h.id).insertAdjacentHTML("afterend", `
        <details class="inline-toc">
          <summary>${t("本章小节", "In this section")} (${h.subs.length}) ${icon("down")}</summary>
          ${h.subs.join("")}
        </details>`);
    }
    return `<li><a href="#${h.id}"><span>${escapeHtml(num)}</span>${escapeHtml(label)}</a></li>`;
  }).join("");
}

function renderSubToc(chapterId) {
  if (activeChapterId === chapterId) return;
  activeChapterId = chapterId;
  chaptersList.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const active = chaptersList.querySelector(`a[href="#${CSS.escape(chapterId)}"]`);
  active?.setAttribute("aria-current", "true");
  revealLink(active, chapterNav);
  toc.innerHTML = headings.find(h => h.id === chapterId)?.subs.join("") || "";
  const guideLink = document.querySelector(".reading-links a");
  guideLink.hash = chapterId === "sec-appendix-c" ? "lin-spec/start" : "";
}

function onScroll() {
  if (!sections.length) return;
  const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 72;
  let currentChapter = null;
  let currentSub = null;
  for (const el of sections) {
    if (el.getBoundingClientRect().top <= top + 36) {
      if (el.tagName === "H2") { currentChapter = el.id; currentSub = null; }
      else if (el.tagName === "H3") { currentSub = el.id; }
    } else break;
  }
  const firstChapter = headings.find(h => h.level === 2)?.id;
  if (currentChapter || firstChapter) renderSubToc(currentChapter || firstChapter);
  if (!toc.offsetWidth) return;
  const previous = toc.querySelector("[aria-current]");
  const link = currentSub ? toc.querySelector(`a[href="#${CSS.escape(currentSub)}"]`) : null;
  if (link === previous) return;
  previous?.removeAttribute("aria-current");
  link?.setAttribute("aria-current", "location");
  revealLink(link, toc.parentElement, toc.previousElementSibling.offsetHeight + 6);
}

function buildSearchIndex() {
  const entries = [];
  let chapterTitle = "";
  let section;
  for (const el of content.children) {
    if (/^H[234]$/.test(el.tagName)) {
      const title = el.textContent.replace(/#$/, "").trim();
      const chapter = el.tagName === "H2";
      if (chapter) chapterTitle = title;
      section = { href: "#" + el.id, title, chapter, sub: chapter ? t("章节", "Chapter") : chapterTitle, body: "" };
      entries.push(section);
    } else if (section && !el.matches(".inline-toc")) {
      if (el.matches(".table-scroll")) {
        for (const row of el.querySelectorAll("tbody tr")) {
          const labels = Array.from(row.cells, c => c.textContent.trim());
          if (!row.dataset.symbol) section.body += " " + labels.join(" ");
          else entries.push({
            href: "#" + row.id, title: row.dataset.symbol,
            sub: labels.at(-1).slice(0, 84), body: labels.join(" ")
          });
        }
      } else {
        for (const link of el.querySelectorAll(".keyword-index code a")) {
          entries.push({ href: link.hash, title: link.textContent, sub: link.title });
        }
        for (const rule of el.querySelectorAll(".tok-ebnf-lhs[data-symbol]")) {
          entries.push({ href: "#" + rule.id, title: rule.dataset.symbol, sub: section.title });
        }
        section.body += " " + (el.querySelector("pre") || el).textContent;
      }
    }
  }
  return entries.map(searchEntry);
}

function selectResult(i) {
  const items = results.children;
  if (!items.length) return;
  items[selection]?.removeAttribute("aria-current");
  selection = (i + items.length) % items.length;
  const item = items[selection];
  item.setAttribute("aria-current", "true");
  item.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function findResults() {
  searchIndex ??= buildSearchIndex();
  showResults(results, searchIndex, input.value);
  selectResult(0);
}

function openSearch() {
  search.showModal();
  input.select();
  findResults();
}

document.getElementById("chapterToggle").addEventListener("click", () => {
  chapterDrawer.append(chapterNav);
  chapterDrawer.showModal();
  chapterNav.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
});
chapterDrawer.addEventListener("close", () => document.querySelector(".guide-sidebar").append(chapterNav));
matchMedia("(max-width: 900px)").addEventListener("change", () => chapterDrawer.close());

for (const dialog of [chapterDrawer, search]) {
  dialog.querySelector("button").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target.closest("a")) {
      dialog.close();
    } else if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    }
  });
}

document.getElementById("searchToggle").addEventListener("click", openSearch);
input.addEventListener("input", findResults);
input.addEventListener("keydown", event => {
  if (event.isComposing || !results.children.length) return;
  if (event.key === "Enter") {
    event.preventDefault();
    results.children[selection]?.click();
  } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
    event.preventDefault();
    selectResult(selection + (event.key === "ArrowUp" ? -1 : 1));
  }
});
document.addEventListener("keydown", event => {
  if (chapterDrawer.open || search.open || event.isComposing || event.altKey) return;
  const key = event.key.toLowerCase();
  if ((event.metaKey || event.ctrlKey) ? key === "k" : key === "/" || key === "s") {
    event.preventDefault();
    openSearch();
  }
});

if (versionBtn && versionMenu) {
  versionBtn.addEventListener("click", () => {
    if (versionMenu.hidden) openVersionMenu();
    else closeVersionMenu();
  });
  versionMenu.addEventListener("click", event => {
    const opt = event.target.closest("[data-ver-id]");
    if (opt) {
      closeVersionMenu();
      setVersion(opt.dataset.verId);
    }
  });
  versionBtn.addEventListener("keydown", event => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (versionMenu.hidden) openVersionMenu();
      else {
        const delta = event.key === "ArrowDown" ? 1 : -1;
        focusedVerIdx = (focusedVerIdx + delta + versions.length) % versions.length;
        renderVersionMenu();
        revealLink(versionMenu.querySelector(`[data-idx="${focusedVerIdx}"]`), versionMenu, 4);
      }
    } else if (event.key === "Enter" || event.key === " ") {
      if (!versionMenu.hidden) {
        event.preventDefault();
        closeVersionMenu();
        setVersion(versions[focusedVerIdx].id);
      }
    } else if (event.key === "Escape" && !versionMenu.hidden) {
      event.preventDefault();
      closeVersionMenu();
    }
  });
  document.addEventListener("click", event => {
    if (!versionMenu.hidden && !versionPicker.contains(event.target)) closeVersionMenu();
  });
}
content.addEventListener("click", event => {
  const details = event.target.closest(".inline-toc a")?.closest("details");
  if (details) details.open = false;
  const btn = event.target.closest("[data-switch-version]");
  if (btn) setVersion(btn.dataset.switchVersion);
});

// A permalink can arrive before Markdown has loaded, so :target alone is unreliable.
function highlightSymbol() {
  content.querySelector("[data-active]")?.removeAttribute("data-active");
  const target = document.getElementById(location.hash.slice(1));
  if (target?.hasAttribute("data-symbol")) target.setAttribute("data-active", "");
  return target;
}

window.addEventListener("hashchange", highlightSymbol);
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", onScroll);

async function render(language) {
  lang = language;
  await loadVersions();
  if (lang !== language) return;
  syncVersionSelect();
  const targetVersion = currentVersion;
  input.placeholder = t("搜索章节、文法、关键词或诊断码", "Search sections, grammar, keywords or codes");
  content.innerHTML = `<p class="spec-loading">${t("正在加载语言规范…", "Loading specification…")}</p>`;
  try {
    const { md, resolvedLang } = await loadSpec(language, targetVersion);
    if (lang !== language || currentVersion !== targetVersion) return;
    effectiveLang = resolvedLang;
    const parsed = parseMarkdown(md);
    headings = parsed.headings;
    content.innerHTML = parsed.html;
    if (parsed.title) document.title = parsed.title;
    sections = Array.from(content.querySelectorAll("h2, h3"));
    activeChapterId = null;
    searchIndex = null;
    indexSymbols();
    buildNav();
    const target = location.hash && highlightSymbol();
    if (target) target.scrollIntoView({ behavior: "instant" });
    else if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    onScroll();
  } catch {
    if (lang !== language || currentVersion !== targetVersion) return;
    const gitRef = targetVersion === "dev" ? "main" : targetVersion;
    content.innerHTML = `<p class="spec-error">${t(
      "无法加载规范文件。本地预览请在仓库根目录启动静态服务器，或直接查看 ",
      "Unable to load specification markdown. Serve the repository root locally, or read "
    )}<a href="${repo}/blob/${encodeURIComponent(gitRef)}/docs/${language === "zh" ? "spec.md" : "spec.en.md"}">GitHub</a>.</p>`;
  }
}

mountSite("spec", render);
