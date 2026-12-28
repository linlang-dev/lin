// Shared examples and IDs keep the two language editions in sync.
const inline = text => text.replace(/`([^`]+)`/g, (_, code) =>
  "<code>" + code.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;") + "</code>"
);

export function p(zh, en) {
  return { zh: { p: inline(zh) }, en: { p: inline(en) } };
}

export function example(code, title, src) {
  return { code, title, src };
}

export function table(columns, ...rows) {
  const render = lang => ({ table: [columns, ...rows].map(row =>
    row.map(cell => inline(Array.isArray(cell) ? cell[lang] : cell))) });
  return { zh: render(0), en: render(1) };
}

export function related(lesson, section) {
  return { related: true, lesson, section };
}

export function topic(id, zh, en, ...blocks) {
  const render = (lang, h) => ({ id, h, blocks: blocks.map(block => block[lang] ?? block) });
  return { zh: render("zh", zh), en: render("en", en) };
}

export function chapter(id, zh, en, leadZh, leadEn, ...topics) {
  const render = (lang, title, lead) => ({ title, lead, sections: topics.map(item => item[lang]) });
  return { id, zh: render("zh", zh, leadZh), en: render("en", en, leadEn) };
}
