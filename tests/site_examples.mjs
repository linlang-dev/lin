// Run with `just check-site` after rebuilding the Playground. No browser or network required.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as counter from "../site/lin-spec/counter.js";
import { skeleton } from "../site/lin-spec/lean.js";
import * as progress from "../site/contract-example.js";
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
const { examples, variant } = await import("../site/examples.js");
const { projects } = await import("../site/showcase/showcase.js");
const { chapters } = await import("../site/guide/chapters.js");
const { lessons, curriculum, chapters: tourChapters } = await import("../site/tour/lessons.js");
const { catalogGroups } = await import("../site/tour/catalog.js");
const { completedLessons, lessonDraft, lessonIndex, updateDraft } = await import("../site/tour/progress.js");
const { classifyLinSnippet } = await import("../site/guide/snippets.js");
const { optionId } = await import("../site/guide/options.js");
const { specHeadingId } = await import("../site/document-nav.js");
const { keywordSections, highlightLin } = await import("../site/site.js");

function unique(ids, name) {
  assert.equal(new Set(ids).size, ids.length, "Duplicate " + name);
  return new Set(ids);
}

unique(projects.map(p => p.id), "showcase project");
for (const project of projects) {
  const image = project.image || project.id + ".jpg";
  assert.ok(existsSync(new URL("site/showcase/assets/" + image, root)), project.id + " preview");
  assert.equal(project.categories.includes("web"), Boolean(project.demo), project.id + " demo filter");
  assert.ok(project.description[0] && project.description[1], project.id + " translation");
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

function guideLinks(lang) {
  return unique(chapters.flatMap(c => [c.id, ...c[lang].sections.flatMap(s => {
    const path = c.id + "/" + s.id;
    const heads = c.paged ? s.blocks.filter(b => b.id && b.h3) : [];
    return [path, ...heads.map(b => path + "/" + b.id)];
  })]), "guide section");
}

const guideIds = guideLinks("zh");
assert.deepEqual(guideLinks("en"), guideIds, "English handbook links differ from Chinese");

// Compare against the words returned by the lexer, not a second list in the tests.
const matcher = read("compiler/syntax/intern.lin").match(/pub fun MatchKeywordOrBool\([\s\S]*?^\}/m)[0];
const hardKeywords = [...matcher.matchAll(/return "([a-z]+)"/g)].map(m => m[1])
  .filter(word => word !== "true" && word !== "false").sort();
assert.ok(hardKeywords.length);
assert.deepEqual(Object.keys(keywordSections).sort(), hardKeywords, "Editor keywords differ from the lexer");
for (const word of hardKeywords) {
  assert.match(highlightLin(word), /tok-keyword/, word);
  if (word !== "self") assert.equal(highlightLin("`" + word + "`"), "`" + word + "`");
}
assert.equal(highlightLin("type"), "type");
const targetCount = JSON.parse(execFileSync(lin, ["targets", "--json"], { encoding: "utf8" })).length;
assert.ok(read("site/index.html").includes(`"${targetCount} build targets">${targetCount} 个编译目标`), "Homepage target count");
const diagnostics = read("compiler/diag/diag.lin").match(/pub enum DiagCode\s*\{([^}]*)\}/)[1]
  .match(/[A-Z]+\d{3}/g).sort();

function specIndex(file) {
  const md = read(file);
  const keywordSection = md.match(/^### 2\.4 [\s\S]*?(?=^### 2\.5 )/m)[0];
  const listed = keywordSection.match(/```text\n([^`]+)```/)[1].trim().split(/\s+/);
  assert.deepEqual(listed.sort(), hardKeywords, file + " hard keywords differ from the lexer");
  assert.ok(keywordSection.includes(String(hardKeywords.length)), file + " hard keyword count");
  const contextual = [...keywordSection.matchAll(/^\| `(\w+)` \|/gm)].map(m => m[1]).sort();
  assert.deepEqual(contextual, ["_", "alias", "dyn", "file", "out", "where"], file + " contextual words");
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
for (const [word, section] of Object.entries(keywordSections)) {
  assert.ok(spec.headings.has("sec-" + section), word + " -> " + section);
}
// Keep cross-page links in sync with handbook routes and Lin Spec tabs.
const levelIds = new Set([...read("site/lin-spec/index.html")
  .matchAll(/role="tab" id="(l\d+)"/g)].map(m => m[1]));
assert.deepEqual(levelIds, new Set(Object.keys(counter.commands)));
for (const file of ["site/index.html", "site/ai/index.html", "site/lin-spec/index.html"]) {
  for (const [, href] of read(file).matchAll(/href="([^"]+#[^"]+)"/g)) {
    const link = new URL(href, new URL(file, root));
    const hash = link.hash.slice(1);
    if (link.pathname.endsWith("/guide/index.html")) assert.ok(guideIds.has(hash), file + " -> " + href);
    if (link.pathname.endsWith("/lin-spec/index.html")) assert.ok(levelIds.has(hash), file + " -> " + href);
    if (link.pathname.endsWith("/spec/index.html")) assert.ok(spec.headings.has(hash), file + " -> " + href);
  }
}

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
  const usage = details.split("\n").filter(s => /^(Usage:|  (?:-|check |verify |export ))/.test(s)).join(" ");
  const documented = flags(labels.join(" "));
  const mentioned = flags(details);
  for (const flag of flags(usage)) assert.ok(documented.has(flag), cmd.id + " missing " + flag);
  for (const flag of documented) assert.ok(mentioned.has(flag), cmd.id + " unknown " + flag);
}
console.log(`${chapters.length} chapters, ${commands.length} commands, ${diagnostics.length} diagnostics, ${hardKeywords.length} keywords and ${projects.length} projects checked.`);

// Exercise the exact sources, CLI commands and MCP request shown by the site.
// Keep Lean optional. Check both exports against the displayed skeletons.
const temp = mkdtempSync(join(tmpdir(), "lin-site-"));
function invoke(cwd, args, status = 0, input) {
  const run = spawnSync(lin, args, {
    cwd, encoding: "utf8", input, timeout: 60000,
    env: { ...process.env, LIN_TOOLCHAIN: "local", LIN_SYSROOT: fileURLToPath(root) }
  });
  if (run.error) throw run.error;
  assert.equal(run.status, status, args.join(" ") + "\n" + run.stdout + run.stderr);
  return run.stdout;
}

function checkSpecExamples() {
  const dir = join(temp, "counter");
  invoke(temp, ["init", "--lib", "counter"]);
  appendFileSync(join(dir, "lin.toml"), "\n" + counter.settings + "\n");
  writeFileSync(join(dir, "src/counter.lins"), counter.specification + "\n");
  const verify = (level, expected) => {
    const args = counter.commands[level].split(" ").slice(1);
    const status = expected.status === "failed" ? 1 : 0;
    const report = JSON.parse(invoke(dir, [...args, "--format", "json"], status));
    assert.equal(report.lockedHashMatch, true);
    for (const [key, value] of Object.entries(expected)) {
      assert.deepEqual(report.results[0][key], value, level + "." + key);
    }
    return report;
  };
  for (const fixed of [false, true]) {
    writeFileSync(join(dir, "src/counter.lin"), (fixed ? counter.corrected : counter.original) + "\n");
    if (!fixed) invoke(dir, ["spec", "lock"]);
    verify("l1", counter.results.l1);
    verify("l2", counter.results.l2);
    const l3 = verify("l3", fixed ? counter.results.proved : counter.results.failed);
    const request = { jsonrpc: "2.0", id: 1, method: "tools/call", params: counter.verificationRequest };
    const { result } = JSON.parse(invoke(dir, ["mcp"], 0, JSON.stringify(request) + "\n"));
    assert.deepEqual(JSON.parse(result.content[0].text), l3, "MCP and CLI counter example differ");
    verify("l4", counter.results.l4);
    const file = readFileSync(join(dir, ".lin/spec-export/lean4/Counter.lean"), "utf8");
    assert.equal(file.replaceAll("\r", "").replace(/^--.*$/gm, "").trim(), skeleton(fixed));
  }
  const progressDir = join(temp, "progress");
  invoke(temp, ["init", "--lib", "progress"]);
  writeFileSync(join(progressDir, "src/progress.lins"), progress.contract + "\n");
  for (const fixed of [false, true]) {
    writeFileSync(join(progressDir, "src/progress.lin"), (fixed ? progress.corrected : progress.original) + "\n");
    if (!fixed) invoke(progressDir, ["spec", "lock"]);
    const report = JSON.parse(invoke(progressDir, progress.verifyCommand.split(" ").slice(1), fixed ? 0 : 1));
    assert.deepEqual(report, fixed ? progress.passed : progress.failed, "Handbook progress example");
  }
}
try {
  checkSpecExamples();
} finally {
  rmSync(temp, { recursive: true, force: true });
}
console.log("Checked Lin Spec examples, MCP verification and Lean 4 exports.");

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

const expected = {
  shapes: ["area = 42", "area = 25"],
  errors: ["odd", "result = 21"],
  generic: ["42\nWeb", "64\nWeb"],
  tasks: ["sum = 25", "sum = 34"],
  serde: ["{\"x\":3,\"y\":4}", "{\"x\":8,\"y\":5}"],
  option: ["42\n0", "42\n16"],
  hello: ["Hello, Lin!", "Hello, World!"],
  structs: ["Hello, Lin! score = 100", "Hello, World! score = 100"],
  collections: ["sum=100, lin=100\nstrings: HELLO | LIN | WASM\njson: Lin | path: src/app/main.lin", "sum=60, lin=100\nstrings: HELLO | LIN | WASM\njson: Lin | path: src/app/main.lin"],
  box: ["Fib(12) = 144\nSum = 42", "Fib(10) = 55\nSum = 42"],
  platform: ["Target: wasm32-wasi"],
  counter: ["before = 0\nafter  = 255", "before = 255\nafter  = 255"],
  progress: ["x=42   before=42   after=42\nx=120   before=100   after=100\nx=-50   before=-50   after=0"]
};
unique(examples.map(ex => ex.id), "Playground example");
const playground = [];
for (const example of examples) {
  const { id, code, guide } = example;
  assert.ok(guideIds.has(guide), id + " -> " + guide);
  const programs = [code, variant(example)].filter(Boolean);
  assert.equal(programs.length, expected[id]?.length, id + " missing expected output");
  assert.equal(new Set(programs).size, programs.length, id + " suggested edit had no effect");
  for (const [i, program] of programs.entries()) {
    await run(program, "Playground " + id);
    assert.equal(result.stdout.trimEnd(), expected[id][i], id + " output");
    playground.push({ id, code: program });
  }
}
// A minimal program needs the built-in integer printer even without any imports.
await run("pub fun Main() { Println(42) }", "Integer printing");
assert.equal(result.stdout, "42\n");

// A program can run correctly and still have misleading editor diagnostics.
// Keep a single open file and switch lessons, just as the Tour does.
await import("../site/lsp-worker.js");
for (const lesson of [...curriculum, ...playground]) {
  for (const text of [lesson.code, lesson.solution].filter(Boolean)) {
    result = undefined;
    await self.onmessage({ data: { reqId: 1, op: "sync", uri: "file:///workspace/main.lin", text } });
    assert.ok(result?.ok, lesson.id + " LSP: " + result?.error);
    const errors = result.diagnostics.filter(d => d.severity == null || d.severity <= 2);
    assert.deepEqual(errors, [], lesson.id + " editor diagnostics");
  }
}
console.log(`Passed ${curriculum.length} browser lessons (${exercises.length} exercises), ${guides.size} handbook programs and ${playground.length} Playground programs.`);
