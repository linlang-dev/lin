import { mountSite, repo, icon, t, escapeHtml, highlightLin } from "../site.js";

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

function latestVersionEntry() {
  return versions.find(v => v.latest)
    || versions.find(v => v.id !== "dev" && !v.prerelease)
    || versions[0];
}
let lang = "zh";
let effectiveLang = "zh";
let headings = [];
let sections = [];
let activeChapterId = null;
let searchIndex = null;
let selection = 0;

function highlightEbnf(source) {
  const tokens = /(\(\*.*?\*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|::=|->|[=|\[\]{}(),;.*+?])/g;
  const renderPart = part => {
    let out = "";
    let last = 0;
    for (const match of part.matchAll(tokens)) {
      if (match.index > last) out += escapeHtml(part.slice(last, match.index));
      const m = match[0];
      const safe = escapeHtml(m);
      if (m.startsWith("(*")) out += `<span class="tok-ebnf-comment">${safe}</span>`;
      else if (m.startsWith('"') || m.startsWith("'")) out += `<span class="tok-ebnf-term">${safe}</span>`;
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

function headingId(rawText, used) {
  const plain = rawText.replace(/`([^`]+)`/g, "$1").trim();
  let base;
  const numMatch = plain.match(/^(\d+(?:\.\d+)*)\b/);
  const appMatch = plain.match(/^(?:附录|Appendix)\s+([A-Z])(?:\.(\d+))?\b/i);
  if (appMatch) {
    base = `sec-appendix-${appMatch[1].toLowerCase()}${appMatch[2] ? "-" + appMatch[2] : ""}`;
  } else if (numMatch) {
    base = `sec-${numMatch[1].replaceAll(".", "-")}`;
  } else {
    base = "sec-" + plain.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-").replace(/^-|-$/g, "");
  }
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let n = 2;
  while (used.has(`${base}-${n}`)) n++;
  const unique = `${base}-${n}`;
  used.add(unique);
  return unique;
}

function resolveHref(raw) {
  if (/^(https?:|mailto:|#)/i.test(raw)) return raw;
  if (/^[a-z0-9_.-]+\.md(?:#.*)?$/i.test(raw)) {
    const defaultId = latestVersionEntry()?.id || "dev";
    const vParam = currentVersion === defaultId ? "" : `&v=${encodeURIComponent(currentVersion)}`;
    if (raw === "spec.en.md") return `?lang=en${vParam}`;
    if (raw === "spec.md") return `?lang=zh${vParam}`;
    return `${repo}/blob/main/docs/${raw}`;
  }
  return "#";
}

function renderInline(text) {
  const codeSpans = [];
  let s = text.replace(/`([^`]+)`/g, (_, code) => {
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
      else if (codeLang === "ebnf") body = highlightEbnf(src);
      else body = escapeHtml(src);
      const label = codeLang || "text";
      out.push(`<div class="code-card">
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
        const verLabel = entry ? entry.label : currentVersion;
        out.push(`<p class="eyebrow">${t("语言参考规范", "Language Reference")} · ${escapeHtml(verLabel)}</p>`);
        out.push(`<h1 id="top-title">${renderInline(raw)}</h1>`);
        out.push(`<div class="spec-meta">
          <a href="${repo}/blob/${encodeURIComponent(gitRef)}/${srcFile}" target="_blank" rel="noopener">${t("查看源文件", "View source")} (${srcFile})</a>
          <a href="${repo}/blob/main/docs/decisions.md" target="_blank" rel="noopener">${t("设计决策与否决记录", "Design decisions")}</a>
        </div>`);
        const latestEntry = latestVersionEntry();
        const isNonLatest = Boolean(latestEntry && currentVersion !== latestEntry.id);
        if (isNonLatest || effectiveLang !== lang) {
          const notes = [];
          if (isNonLatest) {
            if (entry && (entry.id === "dev" || entry.dev)) {
              notes.push(t(
                `当前正在查看 <strong>${escapeHtml(verLabel)}</strong> 开发版本。`,
                `You are viewing the development <strong>${escapeHtml(verLabel)}</strong> specification.`
              ));
            } else if (entry && entry.prerelease) {
              notes.push(t(
                `当前正在查看 <strong>${escapeHtml(verLabel)}</strong> 预发布版本。`,
                `You are viewing the prerelease <strong>${escapeHtml(verLabel)}</strong> specification.`
              ));
            } else {
              notes.push(t(
                `当前正在查看 <strong>${escapeHtml(verLabel)}</strong> 历史版本。`,
                `You are viewing the archived <strong>${escapeHtml(verLabel)}</strong> specification.`
              ));
            }
          }
          if (effectiveLang !== lang) {
            notes.push(t(
              "该版本暂无中文版，已回退显示英文版。",
              "This version is only available in Chinese."
            ));
          }
          const latestBtn = isNonLatest
            ? `<button type="button" data-switch-version="${escapeHtml(latestEntry.id)}">${t(`切换至稳定版 (${escapeHtml(latestEntry.label)})`, `Switch to latest (${escapeHtml(latestEntry.label)})`)}</button>`
            : "";
          out.push(`<div class="callout version-banner"><span>${notes.join(" ")}</span>${latestBtn}</div>`);
        }
      } else {
        const id = headingId(raw, usedIds);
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
            versions = data.versions;
          }
        }
      } catch { /* keep default single dev version in local preview */ }
      const defaultId = latestVersionEntry()?.id || "dev";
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
    return lang === "zh"
      ? `${v.label} (开发版)`
      : (v.label.endsWith("-dev") ? v.label : `${v.label} (dev)`);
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
  versionMenu.querySelector(`[data-idx="${focusedVerIdx}"]`)?.scrollIntoView({ block: "nearest" });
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
  const defaultId = latestVersionEntry()?.id || "dev";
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

function buildNav() {
  const chapters = headings.filter(h => h.level === 2);
  chaptersList.innerHTML = chapters.map(h => {
    const m = h.text.match(/^(\d+|(?:附录|Appendix)\s+[A-Z])[\s.．:：]*(.*)$/i);
    const num = m ? m[1].replace(/^(?:附录|Appendix)\s+/i, "") : "";
    const label = m && m[2] ? m[2] : h.text;
    return `<li><a href="#${h.id}"><span>${escapeHtml(num)}</span>${escapeHtml(label)}</a></li>`;
  }).join("");
}

function renderSubToc(chapterId) {
  if (activeChapterId === chapterId) return;
  activeChapterId = chapterId;
  chaptersList.querySelector("[aria-current]")?.removeAttribute("aria-current");
  chaptersList.querySelector(`a[href="#${CSS.escape(chapterId)}"]`)?.setAttribute("aria-current", "true");
  const idx = headings.findIndex(h => h.id === chapterId);
  if (idx === -1) { toc.innerHTML = ""; return; }
  const subs = [];
  for (let i = idx + 1; i < headings.length && headings[i].level > 2; i++) {
    if (headings[i].level === 3) subs.push(headings[i]);
  }
  toc.innerHTML = subs.map(h => `<a href="#${h.id}">${h.html}</a>`).join("");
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
  toc.querySelector("[aria-current]")?.removeAttribute("aria-current");
  if (currentSub) {
    toc.querySelector(`a[href="#${CSS.escape(currentSub)}"]`)?.setAttribute("aria-current", "location");
  }
}

function buildSearchIndex() {
  const entries = [];
  const children = Array.from(content.children);
  let cur = null;
  for (const el of children) {
    if (/^H[234]$/.test(el.tagName)) {
      cur = {
        href: `#${el.id}`,
        title: el.textContent.replace(/#$/, "").trim(),
        level: Number(el.tagName[1]),
        body: ""
      };
      entries.push(cur);
    } else if (cur && el.tagName !== "DIV") {
      cur.body += " " + el.textContent;
    } else if (cur && el.classList.contains("table-scroll")) {
      cur.body += " " + el.textContent;
    }
  }
  let chapterTitle = "";
  return entries.map(e => {
    if (e.level === 2) chapterTitle = e.title;
    return {
      href: e.href,
      title: e.title,
      sub: e.level === 2 ? t("章节", "Chapter") : chapterTitle,
      chapter: e.level === 2,
      text: `${e.title} ${e.body}`.toLowerCase()
    };
  });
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
  const term = input.value.trim().toLowerCase();
  const matches = searchIndex.filter(e => term ? e.text.includes(term) : e.chapter).slice(0, 40);
  results.innerHTML = matches.map(({ href, title, sub }) =>
    `<a href="${href}"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(sub)}</span></a>`
  ).join("");
  if (matches.length) selectResult(0);
  else results.textContent = t("没有匹配的条目", "No matching sections");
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
        versionMenu.querySelector(`[data-idx="${focusedVerIdx}"]`)?.scrollIntoView({ block: "nearest" });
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
  const btn = event.target.closest("[data-switch-version]");
  if (btn) setVersion(btn.dataset.switchVersion);
});

window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", onScroll);

async function render(language) {
  lang = language;
  await loadVersions();
  if (lang !== language) return;
  syncVersionSelect();
  const targetVersion = currentVersion;
  const savedHash = location.hash;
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
    buildNav();
    const target = savedHash && document.getElementById(savedHash.slice(1));
    if (target) target.scrollIntoView({ behavior: "instant" });
    onScroll();
  } catch {
    const gitRef = targetVersion === "dev" ? "main" : targetVersion;
    content.innerHTML = `<p class="spec-error">${t(
      "无法加载规范文件。本地预览请在仓库根目录启动静态服务器，或直接查看 ",
      "Unable to load specification markdown. Serve the repository root locally, or read "
    )}<a href="${repo}/blob/${encodeURIComponent(gitRef)}/docs/${language === "zh" ? "spec.md" : "spec.en.md"}">GitHub</a>.</p>`;
  }
}

mountSite("spec", render);
