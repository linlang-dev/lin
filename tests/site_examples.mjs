// Run with `just check-site` after rebuilding the Playground. No browser or network required.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const read = file => readFileSync(new URL(file, root), "utf8").replaceAll("\r", "");
const lin = fileURLToPath(new URL(".lin/bin/" + (process.platform === "win32" ? "lin.exe" : "lin"), root));
for (const file of [lin, new URL("site/lin-compiler.wasm", root), new URL("site/vfs.json", root)]) {
  assert.ok(existsSync(file), "Missing " + file + ". Run just build-playground-wasm first.");
}
const help = (...args) => execFileSync(lin, ["help", ...args], { encoding: "utf8" });

// Only the site language and theme are read when importing the curriculum.
globalThis.document = { documentElement: { dataset: {} } };
globalThis.location = new URL("site/index.html?lang=zh", root);
Object.defineProperty(globalThis, "localStorage", { value: { getItem: () => null } });
globalThis.matchMedia = () => ({ matches: false });
const { chapters } = await import("../site/guide/chapters.js");
const { lessons, curriculum, chapters: tourChapters } = await import("../site/tour/lessons.js");
const { catalogGroups } = await import("../site/tour/catalog.js");
const { completedLessons, lessonDraft, lessonIndex, updateDraft } = await import("../site/tour/progress.js");
const { classifyLinSnippet } = await import("../site/guide/snippets.js");
const { optionId } = await import("../site/guide/options.js");
const { specHeadingId } = await import("../site/document-nav.js");

function unique(ids, name) {
  assert.equal(new Set(ids).size, ids.length, "Duplicate " + name);
  return new Set(ids);
}

const lessonIds = unique(curriculum.map(l => l.id), "lesson");
unique(lessons.flatMap(l => [l.id, ...(l.previousIds ?? [])]), "lesson URL");
assert.ok(lessons.at(-1).milestone);
assert.deepEqual(lessons.slice(0, -1), curriculum, "Only the final recap sits outside the numbered lessons");
for (const [idx, lesson] of lessons.entries()) {
  for (const id of [lesson.id, ...(lesson.previousIds ?? [])]) assert.equal(lessonIndex(id), idx, id);
}
for (const chapter of tourChapters) {
  const group = curriculum.filter(l => l.chapter === chapter);
  assert.ok(group.length > 1 && group.at(-1).exercise, chapter.en + " needs a closing exercise");
  assert.equal(group.filter(l => l.exercise).length, 1, chapter.en);
}

// Opening a chapter and searching must not reorder the underlying lessons.
{
  const done = new Set(["lists-slices"]);
  const results = (query, filter = "all") => catalogGroups(query, filter, done)
    .flatMap(g => g.rows.map(row => row.item));
  for (const query of ["切片", " SLICES ", "AsSlice", "切片 ToList"]) {
    assert.equal(results(query)[0].id, "lists-slices", query);
  }
  assert.equal(results("dyn")[0].id, "dyn-trait");
  assert.deepEqual(results("try").map(l => l.id), ["maybe-try", "typed-errors"]);
  assert.ok(!results("as").some(l => l.id === "lists-slices"), "as is not AsSlice");
  assert.equal(results("panic")[0].id, "defer");
  assert.equal(results("I64.Parse", "exercise")[0].id, "ex-types");
  assert.ok(!results("切片", "remaining").some(l => l.id === "lists-slices"));
  assert.deepEqual(results("", "exercise"), curriculum.filter(l => l.exercise));
  assert.deepEqual(results(""), curriculum);
}

// Several previously separate lessons can carry their own saved work.
// Loading the merged example, editing and resetting must preserve all of it.
{
  const lesson = lessons[lessonIndex("view-copy")];
  assert.equal(lesson.id, "lists-slices");
  const drafts = {
    "lists-slices": { base: "old starter", code: "my list", previous: "older list" },
    "view-copy": { base: "another starter", code: "my slice" }
  };
  const old = lessonDraft(lesson, drafts);
  assert.equal(old.code, undefined);
  assert.deepEqual(old.older.map(d => d.text), ["my list", "older list", "my slice"]);
  updateDraft(lesson, drafts, "my new draft");
  assert.deepEqual(lessonDraft(lesson, drafts), { ...old, code: "my new draft" });
  updateDraft(lesson, drafts, lesson.code);
  assert.deepEqual(lessonDraft(lesson, drafts), old);
  const migrated = completedLessons(["view-copy", "property-local"]);
  assert.ok(migrated.has(lesson.id));
  assert.ok(!migrated.has("ex-contract"), "An earlier example shouldn't pass an exercise");
}

const guideIds = unique(chapters.flatMap(c => [c.id, ...c.zh.sections.map(s => c.id + "/" + s.id)]), "guide section");
const diagnostics = read("compiler/diag/diag.lin").match(/pub enum DiagCode\s*\{([^}]*)\}/)[1]
  .match(/[A-Z]+\d{3}/g).sort();

function specIndex(file) {
  const md = read(file);
  const headings = new Set();
  for (const [, title] of md.matchAll(/^#{2,4} (.+)$/gm)) specHeadingId(title, headings);
  const codes = [...md.matchAll(/^\| `([A-Z]+\d{3})` \|/gm)].map(m => m[1]).sort();
  assert.deepEqual(codes, diagnostics, file + " diagnostic index");
  const rules = [...md.matchAll(/^```ebnf\n([\s\S]*?)^```/gm)]
    .flatMap(m => [...m[1].matchAll(/^(\w+)\s*=/gm)].map(r => r[1]));
  return { headings, rules };
}

const spec = specIndex("docs/spec.md");
assert.deepEqual(specIndex("docs/spec.en.md"), spec, "Spec headings or grammar differ across languages");
assert.ok(spec.rules.length && spec.headings.size, "Missing grammar or section headings");
const guides = new Set();
const exercises = curriculum.filter(l => l.exercise);
for (const lesson of curriculum) {
  assert.ok(!lesson.localOnly, lesson.id + " should run in the browser");
  assert.ok(lesson.docs?.some(([, url]) => url.startsWith("guide/index.html#")), lesson.id + " needs further reading");
  for (const lang of ["zh", "en"]) {
    assert.ok(lesson.title[lang] && lesson.topics[lang] && lesson.body[lang], lesson.id + " " + lang);
    if (lesson.exercise) assert.ok(lesson.hint?.[lang], lesson.id + " missing hint in " + lang);
  }
  assert.ok(lesson.code, lesson.id);
  if (lesson.exercise) assert.ok(lesson.solution, lesson.id + " has no solution");
  for (const [, url] of lesson.docs ?? []) {
    const [page, hash] = url.split("#");
    if (page.startsWith("guide/") && hash) assert.ok(guideIds.has(hash), lesson.id + " -> " + url);
    if (page.startsWith("spec/") && hash) assert.ok(spec.headings.has(hash), lesson.id + " -> " + url);
  }
}
for (const chapter of chapters) {
  assert.deepEqual(chapter.zh.sections.map(s => s.id), chapter.en.sections.map(s => s.id), chapter.id);
  for (const edition of [chapter.zh, chapter.en]) {
    for (const section of edition.sections) {
      const path = chapter.id + "/" + section.id;
      for (const block of section.blocks) {
        if (block.lesson) assert.ok(lessonIds.has(block.lesson), path + " -> " + block.lesson);
        if (block.section) assert.ok(spec.headings.has("sec-" + block.section), path + " -> " + block.section);
        if (block.code === "lin" && classifyLinSnippet(block.src).runnable) guides.add(block.src);
        if (block.code) continue;
        const html = [block.p, block.html, block.ul, block.ol, block.table].flat(2).join(" ");
        for (const [, hash] of html.matchAll(/href="#([^"]+)"/g)) {
          assert.ok(guideIds.has(hash), path + " -> " + hash);
        }
      }
    }
  }
}

const commands = chapters.find(c => c.id === "commands").zh.sections;
const listed = [...help().matchAll(/^  ([a-z][a-z-]*)\s{2,}/gm)].map(m => m[1]);
assert.deepEqual(commands.map(c => c.id).sort(), listed.sort(), "Guide commands differ from lin help");
const flags = str => new Set([...str.matchAll(/(?:^|[\s\[,(|>])(--?[A-Za-z][\w-]*)\b/g)].map(m => m[1]));
for (const cmd of commands) {
  const rows = cmd.blocks.find(b => b.options)?.table.slice(1) ?? [];
  const labels = rows.map(row => row[0]);
  unique(labels.map(optionId).filter(Boolean), "parameter link for " + cmd.id);
  // Some flags appear only in the synopsis (e.g. run --target). Descriptions
  // may also mention flags for a different command (e.g. vendor and --vendor).
  const details = help(cmd.id);
  const usage = details.split("\n").filter(s => /^(Usage:|  (?:-|check |verify ))/.test(s)).join(" ");
  const documented = flags(labels.join(" "));
  const mentioned = flags(details);
  for (const flag of flags(usage)) assert.ok(documented.has(flag), cmd.id + " missing " + flag);
  for (const flag of documented) assert.ok(mentioned.has(flag), cmd.id + " unknown " + flag);
}
console.log(`${chapters.length} chapters, ${commands.length} commands and ${diagnostics.length} diagnostic codes checked.`);

// Exercise the same worker, compiler and virtual filesystem used by the site.
let result;
globalThis.self = { postMessage(message) { result = message; } };
globalThis.fetch = async name => {
  assert.ok(["lin-compiler.wasm", "vfs.json"].includes(name), "Unexpected fetch: " + name);
  const type = name.endsWith(".wasm") ? "application/wasm" : "application/json";
  return new Response(readFileSync(new URL("site/" + name, root)), { headers: { "Content-Type": type } });
};
await import("../site/playground-worker.js");

async function run(source, name, expectSuccess = true) {
  result = undefined;
  await self.onmessage({ data: { source } });
  assert.equal(result.phase, "done", name + ": " + result.error);
  assert.equal(result.exitCode === 0, expectSuccess, name + ": unexpected exit " + result.exitCode + "\n" + result.stdout);
}

for (const l of curriculum) {
  if (l.exercise) await run(l.code, l.id + " starter", false);
  await run(l.solution ?? l.code, l.id);
}
for (const src of guides) await run(src, "Handbook example starting with " + src.split("\n")[0]);

// A program can run correctly and still have misleading editor diagnostics.
// Keep a single open file and switch lessons, just as the Tour does.
await import("../site/lsp-worker.js");
for (const lesson of curriculum) {
  for (const text of [lesson.code, lesson.solution].filter(Boolean)) {
    result = undefined;
    await self.onmessage({ data: { reqId: 1, op: "sync", uri: "file:///workspace/main.lin", text } });
    assert.ok(result?.ok, lesson.id + " LSP: " + result?.error);
    const errors = result.diagnostics.filter(d => d.severity == null || d.severity <= 2);
    assert.deepEqual(errors, [], lesson.id + " editor diagnostics");
  }
}
console.log(`Passed ${curriculum.length} browser lessons (${exercises.length} exercises) and ${guides.size} handbook programs.`);
