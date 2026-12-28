import { escapeHtml, icon, isLinKeyword, t } from "../site.js";
import { curriculum, chapters } from "./lessons.js";

const name = pair => escapeHtml(t(pair.zh, pair.en));
const number = i => String(i + 1).padStart(2, "0");
const groups = chapters.map((chapter, idx) => ({ chapter, idx, rows: [] }));
for (const [idx, item] of curriculum.entries()) {
  const titles = [item.title.zh, item.title.en].map(s => s.toLowerCase());
  const keywords = [item.topics.zh, item.topics.en].flatMap(s => s.toLowerCase().split(" · "));
  const heading = [...titles, ...keywords].join(" ");
  const text = [heading, item.chapter.zh, item.chapter.en, item.body.zh, item.body.en,
    item.id, item.file, item.code, ...(item.previousIds ?? [])].join(" ").toLowerCase();
  // Match Lin keywords in code and inline syntax, never inside words such as "entry".
  const inline = [item.body.zh, item.body.en].join(" ").match(/`[^`]+`/g) ?? [];
  const syntax = [item.code, ...keywords, ...inline, ...item.docs.map(([label]) => label)]
    .join(" ").toLowerCase();
  const words = new Set(syntax.match(/[a-z_][a-z_0-9]*/g));
  groups[chapters.indexOf(item.chapter)].rows.push({ item, idx, titles, keywords, heading, text, words });
}

// Keep the chapter structure, but put the lesson about a feature ahead of
// examples that only use it. Enter opens the first visible result.
export function catalogGroups(query, filter, completed) {
  const phrase = query.trim().toLowerCase();
  const terms = phrase.split(/\s+/).filter(Boolean);
  function rank(row) {
    if (row.titles.includes(phrase)) return 0;
    if (row.keywords.includes(phrase)) return 1;
    if (terms.every(term => row.heading.includes(term))) return 2;
    return 3;
  }
  const result = [];
  for (const group of groups) {
    const rows = group.rows.filter(({ item, text, words }) => {
      if (filter === "remaining" && completed.has(item.id)) return false;
      if (filter === "exercise" && !item.exercise) return false;
      return terms.every(term => isLinKeyword(term) ? words.has(term) : text.includes(term));
    });
    if (!rows.length) continue;
    if (phrase) rows.sort((a, b) => rank(a) - rank(b));
    result.push({ ...group, rows });
  }
  if (phrase) result.sort((a, b) => rank(a.rows[0]) - rank(b.rows[0]));
  return result;
}

export function setupCatalog(dialog, completed, currentLesson, goTo) {
  const search = dialog.querySelector("#tourSearch");
  const filter = dialog.querySelector("#tourFilter");
  const nav = dialog.querySelector("#tourChapters");
  const jump = dialog.querySelector("#tourChapterJump");
  const list = dialog.querySelector("#tourCatalogList");
  const summary = dialog.querySelector("#tourCatalogSub");
  const matches = dialog.querySelector("#tourMatches");
  let selected = 0;

  function renderRow({ item, idx }) {
    const current = item === currentLesson();
    const done = completed.has(item.id);
    const marker = done ? icon("check") + `<span class="visually-hidden">${t("已完成", "Completed")}</span>` : number(idx);
    return `<button type="button" class="tour-row${done ? " is-done" : ""}" data-idx="${idx}"
        ${current ? 'aria-current="step"' : ""}>
      <span class="tour-num">${marker}</span>
      <span class="tour-name">${name(item.title)}</span>
      ${item.exercise ? `<span class="tour-kind">${t("选做练习", "Exercise")}</span>` : ""}
      <span class="tour-topics">${name(item.topics)}</span>
      ${icon("next")}
    </button>`;
  }

  // Browsing shows a single chapter. Searching or filtering always starts
  // across all chapters, with the option to narrow the results afterwards.
  function render() {
    const filtering = search.value.trim() || filter.value !== "all";
    const visible = catalogGroups(search.value, filter.value, completed);
    const count = visible.reduce((n, group) => n + group.rows.length, 0);
    const done = curriculum.filter(l => completed.has(l.id)).length;
    summary.textContent = filtering
      ? t(`找到 ${count} 课`, `${count} ${count === 1 ? "lesson" : "lessons"}`)
      : t(`已完成 ${done} / ${curriculum.length} 课`, `${done} / ${curriculum.length} completed`);
    const choices = visible.map(g => ({ idx: g.idx, label: name(g.chapter), num: number(g.idx) }));
    if (filtering && choices.length) choices.unshift({ idx: -1, label: t("全部结果", "All results"), num: icon("search") });
    jump.innerHTML = choices.map(c => `<option value="${c.idx}">${c.idx < 0 ? "" : c.num + "  "}${c.label}</option>`).join("");
    jump.disabled = !choices.length;
    jump.value = String(selected);
    nav.innerHTML = choices.map(c => `<button type="button" data-chapter="${c.idx}"
      ${c.idx === selected ? 'aria-current="location"' : ""}><span>${c.num}</span>${c.label}</button>`).join("");

    list.innerHTML = visible.filter(g => selected < 0 || g.idx === selected).map(g => {
      const done = g.rows.filter(r => completed.has(r.item.id)).length;
      return `<section>
        <h3><span>${name(g.chapter)}</span><small>${done} / ${g.rows.length}</small></h3>
        ${g.rows.map(renderRow).join("")}
      </section>`;
    }).join("") || `<div class="tour-empty">${icon("search")}
      <strong>${t("没有匹配的课程", "No matching lessons")}</strong>
      <button type="button" class="tour-helper-btn" data-reset>${t("显示全部课程", "Show all lessons")}</button></div>`;
    matches.textContent = summary.textContent + (selected < 0 ? "" : " · " + t(chapters[selected].zh, chapters[selected].en));
    list.scrollTop = 0;
  }

  function resetSelection() {
    const idx = chapters.indexOf(currentLesson().chapter);
    selected = search.value.trim() || filter.value !== "all" ? -1 : idx < 0 ? chapters.length - 1 : idx;
    render();
  }

  function open() {
    search.placeholder = matchMedia("(max-width: 600px)").matches
      ? t("搜索课程", "Search lessons")
      : t("搜索课程、语法或 API", "Search lessons, syntax or APIs");
    search.value = "";
    filter.value = "all";
    filter.setAttribute("aria-label", t("筛选课程", "Filter lessons"));
    nav.setAttribute("aria-label", t("章节", "Chapters"));
    jump.setAttribute("aria-label", t("选择章节", "Select a chapter"));
    if (!dialog.open) dialog.showModal();
    resetSelection();
    list.querySelector('[aria-current="step"]')?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }

  dialog.querySelector("#tourCatalogClose").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }
    if (event.target.closest("[data-reset]")) { open(); search.focus(); }
    const row = event.target.closest("[data-idx]");
    if (row) {
      dialog.close();
      goTo(Number(row.dataset.idx));
    }
  });
  search.addEventListener("input", resetSelection);
  filter.addEventListener("change", resetSelection);
  nav.addEventListener("click", event => {
    const btn = event.target.closest("button[data-chapter]");
    if (!btn) return;
    selected = Number(btn.dataset.chapter);
    render();
    nav.querySelector("[aria-current]")?.focus({ preventScroll: true });
  });
  jump.addEventListener("change", () => {
    selected = Number(jump.value);
    render();
  });
  dialog.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.target === search && event.key === "Enter") {
      event.preventDefault();
      list.querySelector("[data-idx]")?.click();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (event.target !== search && !list.contains(event.target)) return;
    const rows = [...list.querySelectorAll("[data-idx]")];
    const i = rows.indexOf(event.target);
    event.preventDefault();
    if (event.key === "ArrowDown") rows[i + 1]?.focus();
    else if (i > 0) rows[i - 1].focus();
    else search.focus();
  });
  return open;
}
