// Shared by the handbook and the language specification.
import { escapeHtml, t } from "./site.js";

export function revealLink(link, panel, inset = 10) {
  if (!link || !panel?.clientHeight) return;
  const item = link.getBoundingClientRect();
  const box = panel.getBoundingClientRect();
  if (item.top < box.top + inset) panel.scrollTop += item.top - box.top - inset;
  else if (item.bottom > box.bottom - 10) panel.scrollTop += item.bottom - box.bottom + 10;
}

const clean = text => text.replace(/\s+/g, " ").trim();

export function searchEntry({ href, title, sub, body = "", aliases = "", chapter = false, option = false }) {
  const summary = clean(body);
  return {
    href, title, sub, chapter, option, summary,
    label: clean(title).toLowerCase(),
    alias: clean(aliases).toLowerCase(),
    body: summary.toLowerCase(),
  };
}

function rank(entry, term, words) {
  if (entry.option && !words.some(word => word.startsWith("-"))) return -1;
  if (entry.label === term || entry.alias === term) return 0;
  if (entry.label.startsWith(term) || entry.label === "lin " + term) return 1;
  if (entry.label.includes(term) || entry.alias.includes(term)) return 2;
  if (entry.body.includes(term)) return 3;
  if (words.length > 1 && words.every(w => entry.label.includes(w) || entry.alias.includes(w) || entry.body.includes(w))) return 4;
  return -1;
}

export function showResults(results, index, query) {
  const term = clean(query).toLowerCase();
  const words = term.split(" ");
  const matches = term
    ? index.map(entry => ({ entry, rank: rank(entry, term, words) }))
      .filter(hit => hit.rank >= 0).sort((a, b) => a.rank - b.rank).map(hit => hit.entry)
    : index.filter(entry => entry.chapter);

  results.innerHTML = matches.map(entry => {
    const pos = term && !entry.label.includes(term) ? entry.body.indexOf(term) : -1;
    const start = Math.max(0, pos - 24);
    const excerpt = pos >= 0
      ? `<small>${start ? "…" : ""}${escapeHtml(entry.summary.slice(start, pos))}<mark>${escapeHtml(entry.summary.slice(pos, pos + term.length))}</mark>${escapeHtml(entry.summary.slice(pos + term.length, pos + term.length + 48))}</small>`
      : "";
    return `<a href="${escapeHtml(entry.href)}"><strong>${escapeHtml(entry.title)}</strong><span>${escapeHtml(entry.sub)}</span>${excerpt}</a>`;
  }).join("");
  if (!matches.length) results.textContent = t("没有匹配的条目", "No matching sections");
}

export function specHeadingId(rawText, used) {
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
