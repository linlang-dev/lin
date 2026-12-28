import { lessons, curriculum } from "./lessons.js";

// The Tour used to give each concept its own URL. Keep old bookmarks usable
// without adding those pages to the new lesson count.
const indices = new Map();
for (const [idx, lesson] of lessons.entries()) {
  indices.set(lesson.id, idx);
  for (const id of lesson.previousIds ?? []) indices.set(id, idx);
}

export function lessonIndex(id) {
  return indices.get(id);
}

export function completedLessons(ids) {
  // Retain the original IDs in storage. A previous example can count towards
  // a combined example, but cannot pass a new exercise for the reader.
  const completed = new Set(Array.isArray(ids) ? ids : []);
  for (const lesson of curriculum) {
    if (!lesson.exercise && lesson.previousIds?.some(id => completed.has(id))) {
      completed.add(lesson.id);
    }
  }
  return completed;
}

// 'previous' was a single string before lessons were merged. Keep it even
// when the user also edited the next revision of the starting code.
function draft(entry, base) {
  const code = typeof entry?.code === "string" ? entry.code : undefined;
  const previous = [entry?.previous].flat();
  if (entry?.base !== base) previous.unshift(code);
  return {
    code: entry?.base === base ? code : undefined,
    previous: [...new Set(previous.filter(s => typeof s === "string" && s.length))]
  };
}

export function lessonDraft(lesson, drafts) {
  const { code, previous } = draft(drafts[lesson.id], lesson.code);
  const older = previous.map(text => ({ id: lesson.id, text }));
  for (const id of lesson.previousIds ?? []) {
    for (const text of draft(drafts[id], null).previous) older.push({ id, text });
  }
  return { code, older };
}

export function updateDraft(lesson, drafts, code) {
  const { previous } = draft(drafts[lesson.id], lesson.code);
  const entry = {};
  if (code !== lesson.code) {
    entry.base = lesson.code;
    entry.code = code;
  }
  if (previous.length) entry.previous = previous;
  if (previous.length || code !== lesson.code) drafts[lesson.id] = entry;
  else delete drafts[lesson.id];
}
