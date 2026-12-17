import { mountSite, icon, t, escapeHtml, highlightLin } from "../site.js";
import { chapters } from "./chapters.js";

const content = document.getElementById("guideContent");
const chapterNav = document.getElementById("chapterNav");
const chapterDrawer = document.getElementById("chapterDrawer");
const toc = document.getElementById("toc");
const search = document.getElementById("searchDialog");
const input = document.getElementById("searchInput");
const results = document.getElementById("searchResults");
let lang;
let current;
let headings = [];
let index;
let selection = 0;

function inline(text) {
  return escapeHtml(text).replace(/`([^`]+)`/g, "<code>$1</code>");
}

// Paragraphs, lists, callouts and tables contain authored HTML. Code is always plain source.
function renderBlock(block, id) {
  if (block.p) return `<p>${block.p}</p>`;
  if (block.h3) return `<h3>${inline(block.h3)}</h3>`;
  if (block.callout) return `<div class="callout ${block.callout}">${block.html}</div>`;
  if (block.ul || block.ol) {
    const tag = block.ul ? "ul" : "ol";
    return `<${tag}>${block[tag].map(item => `<li>${item}</li>`).join("")}</${tag}>`;
  }
  if (block.table) {
    const [head, ...rows] = block.table;
    return `<div class="table-scroll" tabindex="0">
      <table>
        <thead><tr>${head.map(cell => `<th scope="col">${cell}</th>`).join("")}</tr></thead>
        <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>`;
  }
  if (block.code) {
    const source = block.code === "lin" ? highlightLin(block.src) : escapeHtml(block.src);
    return `<div class="code-card">
      <div class="code-header">
        <span>${escapeHtml(block.title || block.code)}</span>
        <button type="button" data-copy-target="${id}">${icon("copy")}${t("复制", "Copy")}</button>
      </div>
      <pre tabindex="0"><code id="${id}">${source}</code></pre>
    </div>`;
  }
  return "";
}

function pager(pos) {
  const prev = chapters[pos - 1];
  const next = chapters[pos + 1];
  const link = (item, label) => `<a href="#${item.id}">
    <span>${label}</span>${escapeHtml(item[lang].title)}
  </a>`;
  return `<div class="pager">
    ${prev ? link(prev, t("← 上一章", "← Previous")) : ""}
    ${next ? link(next, t("下一章 →", "Next →"))
      : `<a href="../docs/index.html"><span>${t("API 文档", "API Docs")} →</span>core &amp; std</a>`}
  </div>`;
}

function renderChapter(chapter) {
  current = chapter;
  const { title, lead, sections } = chapter[lang];
  document.title = title + t(" · Lin 使用手册", " · Lin Guide");
  document.querySelector(".footer-brand").hash = chapter.id;
  document.getElementById("chapters").innerHTML = chapters.map(c =>
    `<li><a href="#${c.id}" ${c === chapter ? 'aria-current="page"' : ""}>
      <span>${c.num}</span>${escapeHtml(c[lang].title)}
    </a></li>`
  ).join("");

  const sectionLinks = sections.map(section =>
    `<a href="#${chapter.id}/${section.id}">${inline(section.h)}</a>`
  ).join("");
  toc.innerHTML = sectionLinks;
  content.innerHTML = `
    <p id="${chapter.id}" class="eyebrow">${t(`第 ${chapter.num} 章`, `Chapter ${chapter.num}`)}</p>
    <h1>${escapeHtml(title)}</h1>
    <p class="chapter-lead">${inline(lead)}</p>
    <details class="inline-toc">
      <summary>${t("本页目录", "On this page")}${icon("down")}</summary>
      ${sectionLinks}
    </details>
    ${sections.map(section => `
      <section>
        <h2 id="${chapter.id}/${section.id}">${inline(section.h)}</h2>
        ${section.blocks.map((block, i) => renderBlock(block, `example-${section.id}-${i}`)).join("")}
      </section>`).join("")}
    ${pager(chapters.indexOf(chapter))}`;
  headings = Array.from(content.querySelectorAll("h2"));
}

function markSection() {
  if (!toc.offsetWidth) return;
  const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
  const active = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= top + 32);
  const link = toc.children[Math.max(0, active)];
  if (link.hasAttribute("aria-current")) return;
  toc.querySelector("[aria-current]")?.removeAttribute("aria-current");
  link.setAttribute("aria-current", "location");
}

function navigate() {
  const [chapterId, sectionId] = location.hash.slice(1).split("/");
  const chapter = chapters.find(c => c.id === chapterId) ?? chapters[0];
  if (current !== chapter) renderChapter(chapter);
  const target = sectionId && document.getElementById(`${chapter.id}/${sectionId}`);
  if (target) target.scrollIntoView({ behavior: "instant" });
  else window.scrollTo({ top: 0, behavior: "instant" });
  markSection();
}

window.addEventListener("hashchange", navigate);
window.addEventListener("scroll", markSection, { passive: true });
window.addEventListener("resize", markSection);

// Reuse the chapter list in a native modal on small screens.
document.getElementById("chapterToggle").addEventListener("click", () => {
  chapterDrawer.append(chapterNav);
  chapterDrawer.showModal();
  chapterNav.querySelector("[aria-current]").scrollIntoView({ block: "nearest" });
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

// Index a language only when the search is first opened. Keystrokes filter the prepared text.
function buildIndex() {
  return chapters.flatMap(chapter => {
    const data = chapter[lang];
    const title = `${chapter.num}  ${data.title}`;
    const entries = [{ href: "#" + chapter.id, title, sub: data.lead, chapter: true }];
    for (const section of data.sections) {
      entries.push({
        href: `#${chapter.id}/${section.id}`,
        title: section.h.replaceAll("`", ""),
        sub: title,
        body: section.blocks.map(b =>
          b.p || b.src || b.h3 || b.html || b.ul?.join(" ") || b.ol?.join(" ") || b.table?.flat().join(" ")
        ).join(" ")
      });
    }
    return entries.map(entry => ({
      ...entry,
      text: `${entry.title} ${entry.sub} ${entry.body || ""}`.toLowerCase()
    }));
  });
}

function selectResult(i) {
  const items = results.children;
  items[selection]?.removeAttribute("aria-current");
  selection = (i + items.length) % items.length;
  const item = items[selection];
  item.setAttribute("aria-current", "true");
  item.scrollIntoView({ block: "nearest", behavior: "instant" });
}

function findResults() {
  index ??= buildIndex();
  const term = input.value.trim().toLowerCase();
  const matches = index.filter(entry => term ? entry.text.includes(term) : entry.chapter);
  results.innerHTML = matches.map(({ href, title, sub }) =>
    `<a href="${href}"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(sub)}</span></a>`
  ).join("");
  if (matches.length) selectResult(0);
  else results.textContent = t("没有匹配的章节", "No matching sections");
}

function openSearch() {
  search.showModal();
  input.select();
  findResults();
}
document.getElementById("searchToggle").addEventListener("click", openSearch);
input.addEventListener("input", findResults);
input.addEventListener("keydown", event => {
  if (event.isComposing || !results.children.length) return;
  if (event.key === "Enter") {
    event.preventDefault();
    results.children[selection].click();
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

mountSite("guide", language => {
  lang = language;
  current = null;
  index = null;
  input.placeholder = t("搜索章节、语法或命令", "Search chapters, syntax or commands");
  navigate();
});
