// Hybrid autocomplete for Lin textarea editors: instant lexical fallback + async WASM-LSP semantic completion.
import { escapeHtml } from "./site.js";
import { getLspUri, lspComplete, offsetToLineCol } from "./lin-lsp-client.js";

const KEYWORDS = [
  "pub", "internal", "import", "fun", "def", "struct", "enum", "trait", "type", "const",
  "let", "var", "if", "else", "for", "in", "match", "select", "return", "break", "continue",
  "defer", "try", "box", "spawn", "unsafe", "fixed", "panic", "recover", "where", "self",
  "Self", "dyn", "asm", "as", "is", "true", "false"
];

const BUILTIN_ATTRS = [
  "@When", "@file:When", "@Suppress", "@file:Suppress", "@BuildParam", "@NoGC",
  "@Bare", "@file:Bare", "@Inline", "@Derive", "@Embed", "@Extern", "@Export",
  "@Test", "@Bench", "@Deprecated", "@ReprC", "@Packed", "@Align", "@TailRec",
  "@Cold", "@NoReturn", "@Attribute"
];

let sharedIndexPromise = null;
let sharedIndex = null;

function loadSharedSymbols() {
  if (sharedIndexPromise) return sharedIndexPromise;
  sharedIndexPromise = fetch(new URL("./docs/symbols.json", import.meta.url))
    .then(res => (res.ok ? res.json() : []))
    .then(list => {
      const byMod = new Map();
      const byOwner = new Map();
      const preludeTop = [];
      const allMethods = new Map();
      const mods = [];

      for (const e of list) {
        if (!e || !e.n) continue;
        if (e.k === "mod") {
          mods.push(e);
          continue;
        }
        if (!byMod.has(e.m)) byMod.set(e.m, []);
        byMod.get(e.m).push(e);

        if ((e.m === "core.prelude" || e.m === "std.prelude") && e.k !== "method") {
          preludeTop.push(e);
        }
        if (e.k === "method" && e.n.includes(".")) {
          const dot = e.n.lastIndexOf(".");
          const rawOwner = e.n.slice(0, dot);
          const baseOwner = rawOwner.replace(/\[.*\]$/, "");
          const shortName = e.n.slice(dot + 1);
          const item = { ...e, shortName, owner: baseOwner };
          if (!byOwner.has(baseOwner)) byOwner.set(baseOwner, []);
          byOwner.get(baseOwner).push(item);
          if (!allMethods.has(shortName)) allMethods.set(shortName, item);
        }
      }
      sharedIndex = { byMod, byOwner, preludeTop, allMethods, mods };
      return sharedIndex;
    })
    .catch(() => {
      sharedIndex = {
        byMod: new Map(),
        byOwner: new Map(),
        preludeTop: [],
        allMethods: new Map(),
        mods: []
      };
      return sharedIndex;
    });
  return sharedIndexPromise;
}

// Fast single-pass lexical scan of the current editor buffer for local identifiers, imports, and simple types.
function scanBuffer(src) {
  const imports = new Map(); // alias -> full module name (e.g. "json" -> "std.json")
  const importedMods = new Set();
  const varTypes = new Map(); // local var -> base type name
  const localDecls = new Map(); // name -> { label, kind, detail }
  const localOwnerMethods = new Map(); // owner -> Array<{ label, kind, detail }>
  const words = new Set();

  const lines = src.split("\n");
  let currentDefOwner = "";
  let defDepth = 0;

  for (const raw of lines) {
    const tr = raw.trim();
    if (!tr || tr.startsWith("//")) continue;

    if (currentDefOwner) {
      for (const ch of raw) {
        if (ch === "{") defDepth += 1;
        else if (ch === "}") defDepth -= 1;
      }
      if (defDepth <= 0) {
        currentDefOwner = "";
        defDepth = 0;
      }
    }

    const imp = tr.match(/^import\s+([A-Za-z_][\w.]*)(?:\s+as\s+([A-Za-z_]\w*))?/);
    if (imp) {
      const fullMod = imp[1];
      const alias = imp[2] || (fullMod.includes(".") ? fullMod.slice(fullMod.lastIndexOf(".") + 1) : fullMod);
      imports.set(alias, fullMod);
      importedMods.add(fullMod);
      continue;
    }

    const defM = tr.match(/^def(?:\[[^\]]+\])?\s+([A-Za-z_]\w*)/);
    if (defM) {
      currentDefOwner = defM[1];
      defDepth = 0;
      for (const ch of raw) {
        if (ch === "{") defDepth += 1;
        else if (ch === "}") defDepth -= 1;
      }
      continue;
    }

    const tyM = tr.match(/^(?:pub\s+|internal\s+)?(struct|enum|trait|type)\s+([A-Za-z_]\w*)/);
    if (tyM) {
      localDecls.set(tyM[2], { label: tyM[2], kind: tyM[1], detail: "local" });
      continue;
    }

    const fnM = tr.match(/^(?:pub\s+|internal\s+)?(?:unsafe\s+)?fun\s+([A-Za-z_]\w*)\s*(\[[^\]]+\])?\s*\(([^)]*)\)(?:\s*->\s*([^\{]+))?/);
    if (fnM) {
      const name = fnM[1];
      const sig = `(${fnM[3].trim()})${fnM[4] ? " -> " + fnM[4].trim() : ""}`;
      if (currentDefOwner) {
        if (!localOwnerMethods.has(currentDefOwner)) localOwnerMethods.set(currentDefOwner, []);
        localOwnerMethods.get(currentDefOwner).push({
          label: name,
          kind: "method",
          detail: `${currentDefOwner}${sig}`,
          hasArgs: hasNonSelfArgs(fnM[3])
        });
      } else {
        localDecls.set(name, { label: name, kind: "fun", detail: sig, hasArgs: fnM[3].trim().length > 0 });
      }
      continue;
    }

    const bindM = tr.match(/^(let|var|const)\s+([A-Za-z_]\w*)(?:\s*:\s*\??\^?([A-Za-z_]\w*))?(?:\s*=\s*(.+))?/);
    if (bindM) {
      const [, kw, name, explicitType, rhsRaw] = bindM;
      let inferred = explicitType || "";
      if (!inferred && rhsRaw) {
        const rhs = rhsRaw.trim();
        if (rhs.startsWith('"') || rhs.startsWith('#"')) inferred = "String";
        else if (/^\[\s*:|\[\s*"[^"]*"\s*:/.test(rhs)) inferred = "Map";
        else if (rhs.startsWith("[")) inferred = "List";
        else {
          const ctor = rhs.match(/^(?:box\s+)?([A-Z]\w*)(?:\[[^\]]+\])?(?:\{|\.[A-Z]\w*\s*\()/);
          if (ctor) inferred = ctor[1];
        }
      }
      if (inferred) varTypes.set(name, inferred);
      if (!localDecls.has(name)) {
        localDecls.set(name, { label: name, kind: kw === "const" ? "const" : "var", detail: inferred || kw });
      }
    }
  }

  // Strip comments and strings before collecting buffer words.
  const stripped = src
    .replace(/\/\/[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/"(?:\\.|[^"\\\n])*"/g, " ");
  for (const m of stripped.matchAll(/\b([A-Za-z_]\w{1,})\b/g)) {
    words.add(m[1]);
  }
  return { imports, importedMods, varTypes, localDecls, localOwnerMethods, words };
}

function hasNonSelfArgs(paramsText) {
  const parts = paramsText.split(",").map(s => s.trim()).filter(Boolean);
  return parts.some(p => !/^(?:var\s+)?self\b/.test(p));
}

function sigHasNonSelfArgs(sig) {
  if (!sig) return false;
  const m = sig.match(/\(([^)]*)\)/);
  return m ? hasNonSelfArgs(m[1]) : false;
}

function compactSig(sig) {
  if (!sig) return "";
  const first = sig.split("\n")[0].trim();
  const paren = first.indexOf("(");
  if (paren >= 0) return first.slice(paren);
  return first.length > 36 ? first.slice(0, 35) + "…" : first;
}

// Check if cursor on current line is inside a comment or regular string literal (outside ${...}).
function isInsideCommentOrString(lineBeforeCursor) {
  let inStr = false;
  let interpDepth = 0;
  for (let i = 0; i < lineBeforeCursor.length; i += 1) {
    const ch = lineBeforeCursor[i];
    if (!inStr) {
      if (ch === "/" && lineBeforeCursor[i + 1] === "/") return true;
      if (ch === '"') { inStr = true; continue; }
      if (interpDepth > 0 && ch === "}") { interpDepth -= 1; inStr = true; }
    } else {
      if (ch === "\\") { i += 1; continue; }
      if (ch === "$" && lineBeforeCursor[i + 1] === "{") {
        inStr = false;
        interpDepth += 1;
        i += 1;
        continue;
      }
      if (ch === '"') inStr = false;
    }
  }
  return inStr;
}

function scoreMatch(label, prefix) {
  if (!prefix) return 1;
  const lo = label.toLowerCase();
  const qp = prefix.toLowerCase();
  if (label === prefix) return 0; // exact match already typed
  if (label.startsWith(prefix)) return 5;
  if (lo.startsWith(qp)) return 4;
  if (lo.includes(qp)) return 2;
  return 0;
}

function getCompletions(src, cursorPos, manual) {
  const lineStart = src.lastIndexOf("\n", cursorPos - 1) + 1;
  const lineBefore = src.slice(lineStart, cursorPos);
  if (isInsideCommentOrString(lineBefore)) return null;

  const buf = scanBuffer(src);
  const idx = sharedIndex;
  const items = [];
  const seen = new Set();

  function addItem(item) {
    const key = `${item.kind}:${item.label}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  }

  // 1. Attribute completion: `@prefix` or `@file:prefix`
  const attrMatch = lineBefore.match(/(@(?:file:)?[A-Za-z_]*)$/);
  if (attrMatch) {
    const token = attrMatch[1];
    const start = cursorPos - token.length;
    for (const attr of BUILTIN_ATTRS) {
      const sc = scoreMatch(attr, token);
      if (sc > 0) addItem({ label: attr, kind: "attr", detail: "attribute", score: sc + 10 });
    }
    if (idx && buf.importedMods.has("core.audit")) {
      for (const e of idx.byMod.get("core.audit") || []) {
        const attrName = "@" + e.n;
        const sc = scoreMatch(attrName, token);
        if (sc > 0) addItem({ label: attrName, kind: "attr", detail: "core.audit", score: sc + 12 });
      }
    }
    return finalize(items, start, cursorPos);
  }

  // 2. Import path completion: `import std.prefix` or `import core.prefix`
  const impMatch = lineBefore.match(/^\s*import\s+((?:std|core)\.[A-Za-z_]*)$/);
  if (impMatch && idx) {
    const typed = impMatch[1];
    const start = cursorPos - typed.length;
    for (const m of idx.mods) {
      if (m.n.endsWith(".prelude")) continue;
      const sc = scoreMatch(m.n, typed);
      if (sc > 0) addItem({ label: m.n, kind: "mod", detail: m.d || "module", score: sc + 10 });
    }
    return finalize(items, start, cursorPos);
  }

  // 3. Member / module completion: `recv.prefix`
  const dotMatch = lineBefore.match(/([A-Za-z_]\w*)\.([A-Za-z_]\w*)?$/);
  if (dotMatch) {
    const recv = dotMatch[1];
    const prefix = dotMatch[2] || "";
    const start = cursorPos - prefix.length;

    // 3a. Imported module alias (e.g. `json.`, `path.`, `strings.`)
    if (buf.imports.has(recv) && idx) {
      const modName = buf.imports.get(recv);
      for (const e of idx.byMod.get(modName) || []) {
        if (e.k === "method") continue;
        const sc = scoreMatch(e.n, prefix);
        if (sc > 0) {
          addItem({
            label: e.n,
            kind: e.k,
            detail: compactSig(e.s) || modName,
            callable: e.k === "fun",
            hasArgs: sigHasNonSelfArgs(e.s),
            score: sc + 20
          });
        }
      }
    }

    // 3b. Local or inferred type methods (e.g. `c.` -> `Counter`, `scores.` -> `Map`, `Set.` -> `Set`)
    const ownerType = buf.varTypes.get(recv) || (/^[A-Z]/.test(recv) ? recv : "");
    if (ownerType) {
      for (const m of buf.localOwnerMethods.get(ownerType) || []) {
        const sc = scoreMatch(m.label, prefix);
        if (sc > 0) addItem({ ...m, callable: true, score: sc + 22 });
      }
      if (idx) {
        for (const m of idx.byOwner.get(ownerType) || []) {
          const sc = scoreMatch(m.shortName, prefix);
          if (sc > 0) {
            const boost = (m.m === "core.prelude" || m.m === "std.prelude" || buf.importedMods.has(m.m)) ? 20 : 14;
            addItem({
              label: m.shortName,
              kind: "method",
              detail: compactSig(m.s) || m.m,
              callable: true,
              hasArgs: sigHasNonSelfArgs(m.s),
              score: sc + boost
            });
          }
        }
      }
    }

    // 3c. Fallback: methods matching prefix from prelude & imported modules
    if (items.length === 0 && idx && (prefix.length >= 1 || manual)) {
      for (const m of idx.allMethods.values()) {
        if (m.m !== "core.prelude" && m.m !== "std.prelude" && !buf.importedMods.has(m.m)) continue;
        const sc = scoreMatch(m.shortName, prefix);
        if (sc > 0) {
          addItem({
            label: m.shortName,
            kind: "method",
            detail: `${m.owner}${compactSig(m.s)}`,
            callable: true,
            hasArgs: sigHasNonSelfArgs(m.s),
            score: sc + 8
          });
        }
      }
    }
    return finalize(items, start, cursorPos);
  }

  // 4. Plain identifier / keyword / prelude completion
  const identMatch = lineBefore.match(/([A-Za-z_]\w*)$/);
  const prefix = identMatch ? identMatch[1] : "";
  if (!manual && prefix.length < 2) return null;
  const start = cursorPos - prefix.length;

  // 4a. Local declarations
  for (const d of buf.localDecls.values()) {
    const sc = scoreMatch(d.label, prefix);
    if (sc > 0) {
      addItem({
        label: d.label,
        kind: d.kind,
        detail: d.detail,
        callable: d.kind === "fun",
        hasArgs: Boolean(d.hasArgs),
        score: sc + 18
      });
    }
  }

  // 4b. Imported module aliases
  for (const [alias, fullMod] of buf.imports.entries()) {
    const sc = scoreMatch(alias, prefix);
    if (sc > 0) addItem({ label: alias, kind: "mod", detail: fullMod, score: sc + 16 });
  }

  // 4c. Prelude types, traits, and functions
  if (idx) {
    for (const e of idx.preludeTop) {
      const sc = scoreMatch(e.n, prefix);
      if (sc > 0) {
        addItem({
          label: e.n,
          kind: e.k,
          detail: e.k === "fun" ? compactSig(e.s) : e.m,
          callable: e.k === "fun",
          hasArgs: sigHasNonSelfArgs(e.s),
          score: sc + 14
        });
      }
    }
  }

  // 4d. Lin keywords
  for (const kw of KEYWORDS) {
    const sc = scoreMatch(kw, prefix);
    if (sc > 0) addItem({ label: kw, kind: "kw", detail: "keyword", score: sc + 10 });
  }

  // 4e. Other identifiers already typed in buffer
  for (const w of buf.words) {
    if (w === prefix) continue;
    const sc = scoreMatch(w, prefix);
    if (sc > 0) addItem({ label: w, kind: "id", detail: "word", score: sc + 5 });
  }

  return finalize(items, start, cursorPos);
}

function finalize(items, start, end) {
  if (!items.length) return null;
  items.sort((a, b) => b.score - a.score || a.label.length - b.label.length || a.label.localeCompare(b.label));
  return { items: items.slice(0, 14), start, end };
}

// Compute viewport-clamped caret coordinates inside a textarea using an offscreen mirror div.
let mirrorDiv = null;
function getCaretCoords(ta, pos) {
  if (!mirrorDiv) {
    mirrorDiv = document.createElement("div");
    mirrorDiv.style.position = "fixed";
    mirrorDiv.style.top = "-9999px";
    mirrorDiv.style.left = "-9999px";
    mirrorDiv.style.visibility = "hidden";
    mirrorDiv.style.whiteSpace = "pre";
    mirrorDiv.style.overflowWrap = "normal";
    document.body.append(mirrorDiv);
  }
  const style = getComputedStyle(ta);
  mirrorDiv.style.font = style.font;
  mirrorDiv.style.fontVariantLigatures = style.fontVariantLigatures;
  mirrorDiv.style.letterSpacing = style.letterSpacing;
  mirrorDiv.style.padding = style.padding;
  mirrorDiv.style.tabSize = style.tabSize;
  mirrorDiv.style.boxSizing = style.boxSizing;

  mirrorDiv.textContent = ta.value.slice(0, pos);
  const marker = document.createElement("span");
  marker.textContent = "\u200b";
  mirrorDiv.append(marker);

  const taRect = ta.getBoundingClientRect();
  const lineH = parseFloat(style.lineHeight) || 22;
  const x = taRect.left + marker.offsetLeft - ta.scrollLeft;
  const y = taRect.top + marker.offsetTop - ta.scrollTop;
  return { left: x + window.scrollX, top: y + window.scrollY, lineH };
}

// Shared floating menu singleton.
let menuEl = null;
let activeSession = null;

function ensureMenu() {
  if (menuEl) return menuEl;
  menuEl = document.createElement("div");
  menuEl.className = "lin-ac-menu";
  menuEl.setAttribute("role", "listbox");
  menuEl.hidden = true;
  document.body.append(menuEl);

  menuEl.addEventListener("mousedown", event => {
    // Prevent textarea blur when clicking an item.
    event.preventDefault();
    const row = event.target.closest(".lin-ac-item");
    if (!row || !activeSession) return;
    const idx = Number(row.dataset.idx);
    if (!Number.isNaN(idx)) {
      activeSession.selected = idx;
      acceptActive();
    }
  });

  document.addEventListener("mousedown", event => {
    if (!menuEl || menuEl.hidden) return;
    if (menuEl.contains(event.target)) return;
    if (activeSession && event.target === activeSession.ta) return;
    closeMenu();
  });

  return menuEl;
}

function closeMenu() {
  if (menuEl) menuEl.hidden = true;
  activeSession = null;
}

function renderMenu() {
  if (!activeSession) return;
  const menu = ensureMenu();
  const { items, selected, ta, start } = activeSession;
    const kindLabels = {
      fun: "FN",
      method: "MTH",
      field: "FLD",
      struct: "STR",
      enum: "ENM",
      variant: "VAR",
      trait: "TRT",
      type: "TYP",
      const: "CST",
      mod: "MOD",
      var: "VAR",
      kw: "KW",
      attr: "ATR",
      id: "ID"
    };

  menu.innerHTML = items.map((item, i) => `
    <div class="lin-ac-item${i === selected ? " is-selected" : ""}" role="option" aria-selected="${i === selected}" data-idx="${i}">
      <span class="lin-ac-kind lin-ac-k-${escapeHtml(item.kind)}">${kindLabels[item.kind] || "SYM"}</span>
      <span class="lin-ac-label">${escapeHtml(item.label)}</span>
      <span class="lin-ac-detail">${escapeHtml(item.detail || "")}</span>
    </div>
  `).join("");

  menu.hidden = false;
  const caret = getCaretCoords(ta, start);
  const menuRect = menu.getBoundingClientRect();
  const pad = 10;
  let left = Math.max(window.scrollX + pad, Math.min(caret.left, window.scrollX + window.innerWidth - menuRect.width - pad));
  let top = caret.top + caret.lineH + 4;
  if (top - window.scrollY + menuRect.height > window.innerHeight - pad) {
    const above = caret.top - menuRect.height - 4;
    if (above > window.scrollY + pad) top = above;
  }
  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  menu.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
}

function acceptActive() {
  if (!activeSession) return;
  const { ta, items, selected, start, end } = activeSession;
  const item = items[selected];
  if (!item) return;

  const afterChar = ta.value[end] || "";
  let insertText = item.label;
  let caretDelta = insertText.length;
  if (item.callable && afterChar !== "(") {
    insertText = `${item.label}()`;
    caretDelta = item.hasArgs ? item.label.length + 1 : insertText.length;
  }

  ta.setRangeText(insertText, start, end, "end");
  ta.setSelectionRange(start + caretDelta, start + caretDelta);
  closeMenu();
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

const attached = new WeakSet();

function toggleLineComment(ta) {
  const val = ta.value;
  const selStart = ta.selectionStart;
  const selEnd = ta.selectionEnd;
  const lineStart = val.lastIndexOf("\n", selStart - 1) + 1;
  let lineEnd = val.indexOf("\n", selEnd);
  if (lineEnd < 0) lineEnd = val.length;
  const lines = val.slice(lineStart, lineEnd).split("\n");
  const allCommented = lines.every(l => !l.trim() || /^\s*\/\//.test(l));
  const next = lines.map(l => {
    if (!l.trim()) return l;
    return allCommented ? l.replace(/^(\s*)\/\/\s?/, "$1") : l.replace(/^(\s*)/, "$1// ");
  }).join("\n");
  ta.setRangeText(next, lineStart, lineEnd, "select");
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

function indentSelection(ta, outdent) {
  const val = ta.value;
  const selStart = ta.selectionStart;
  const selEnd = ta.selectionEnd;
  if (!outdent && selStart === selEnd) {
    ta.setRangeText("    ", selStart, selEnd, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  const lineStart = val.lastIndexOf("\n", selStart - 1) + 1;
  let lineEnd = val.indexOf("\n", selEnd);
  if (lineEnd < 0) lineEnd = val.length;
  const lines = val.slice(lineStart, lineEnd).split("\n");
  const next = lines.map(l => (outdent ? l.replace(/^(?:    |\t| {1,3})/, "") : "    " + l)).join("\n");
  ta.setRangeText(next, lineStart, lineEnd, "select");
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}

function mapLspKind(lspKind) {
  switch (lspKind) {
    case 2: return { kind: "method", callable: true };
    case 3: return { kind: "fun", callable: true };
    case 5: return { kind: "field", callable: false };
    case 6: return { kind: "var", callable: false };
    case 7:
    case 22: return { kind: "struct", callable: false };
    case 8: return { kind: "trait", callable: false };
    case 9: return { kind: "mod", callable: false };
    case 13: return { kind: "enum", callable: false };
    case 14: return { kind: "kw", callable: false };
    case 20: return { kind: "variant", callable: false };
    case 21: return { kind: "const", callable: false };
    default: return { kind: "id", callable: false };
  }
}

function getCompletionSpan(src, cursorPos) {
  const lineStart = src.lastIndexOf("\n", cursorPos - 1) + 1;
  const lineBefore = src.slice(lineStart, cursorPos);
  if (isInsideCommentOrString(lineBefore)) return null;
  if (/(@(?:file:)?[A-Za-z_]*)$/.test(lineBefore)) return null;
  const dotM = lineBefore.match(/\.([A-Za-z_]\w*)$/) || lineBefore.match(/(\.)$/);
  if (dotM) {
    const prefix = dotM[1] === "." ? "" : dotM[1];
    return { start: cursorPos - prefix.length, end: cursorPos, prefix, isDot: true };
  }
  const wordM = lineBefore.match(/([A-Za-z_]\w*)$/);
  if (wordM) {
    return { start: cursorPos - wordM[1].length, end: cursorPos, prefix: wordM[1], isDot: false };
  }
  return { start: cursorPos, end: cursorPos, prefix: "", isDot: false };
}

function filterLspItems(rawItems, prefix) {
  const scored = [];
  const seen = new Set();
  for (const it of rawItems) {
    if (!it || !it.label) continue;
    const score = scoreMatch(it.label, prefix);
    if (prefix && score === 0) continue;
    const key = `${it.kind}:${it.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const meta = mapLspKind(it.kind);
    const detail = it.detail ? compactSig(it.detail) : "";
    scored.push({
      score,
      label: it.label,
      kind: meta.kind,
      detail,
      callable: meta.callable,
      hasArgs: meta.callable && sigHasNonSelfArgs(it.detail || ""),
      lsp: true
    });
  }
  scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  return scored.slice(0, 32);
}

export function attachLinAutocomplete(textarea) {
  if (!textarea || attached.has(textarea)) return;
  attached.add(textarea);
  loadSharedSymbols();
  const lspUri = getLspUri(textarea);
  let lspSeq = 0;
  let lspTimer = 0;

  function requestLsp(manual = false) {
    if (textarea.selectionStart !== textarea.selectionEnd) return;
    const cursor = textarea.selectionStart;
    const src = textarea.value;
    const span = getCompletionSpan(src, cursor);
    if (!span) return;
    if (!manual && !span.isDot && span.prefix.length < 2) return;

    const mySeq = ++lspSeq;
    const { line, character } = offsetToLineCol(src, cursor);
    lspComplete(lspUri, src, line, character).then(rawItems => {
      if (mySeq !== lspSeq) return;
      if (textarea.selectionStart !== cursor || textarea.value !== src) return;
      if (!rawItems || rawItems.length === 0) return;
      const items = filterLspItems(rawItems, span.prefix);
      if (items.length === 0) return;
      activeSession = { ta: textarea, items, start: span.start, end: span.end, selected: 0 };
      renderMenu();
    });
  }

  function refresh(manual = false) {
    clearTimeout(lspTimer);
    if (textarea.selectionStart !== textarea.selectionEnd) {
      closeMenu();
      return;
    }
    const res = getCompletions(textarea.value, textarea.selectionStart, manual);
    if (res) {
      activeSession = { ta: textarea, items: res.items, start: res.start, end: res.end, selected: 0 };
      renderMenu();
    } else {
      closeMenu();
    }
    if (manual) requestLsp(true);
    else lspTimer = setTimeout(() => requestLsp(false), 80);
  }

  textarea.addEventListener("input", () => {
    refresh(false);
  });

  textarea.addEventListener("keydown", event => {
    if (event.isComposing) return;

    if (event.ctrlKey && !event.altKey && !event.metaKey && event.code === "Space") {
      event.preventDefault();
      event.stopImmediatePropagation();
      loadSharedSymbols().then(() => refresh(true));
      return;
    }

    if (activeSession && activeSession.ta === textarea) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopImmediatePropagation();
        activeSession.selected = (activeSession.selected + 1) % activeSession.items.length;
        renderMenu();
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        event.stopImmediatePropagation();
        activeSession.selected = (activeSession.selected - 1 + activeSession.items.length) % activeSession.items.length;
        renderMenu();
        return;
      }
      if ((event.key === "Enter" && !event.ctrlKey && !event.metaKey) || event.key === "Tab") {
        event.preventDefault();
        event.stopImmediatePropagation();
        acceptActive();
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeMenu();
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        closeMenu();
      }
    }

    // Shared editor ergonomics (when autocomplete menu is not consuming the key).
    if ((event.ctrlKey || event.metaKey) && event.key === "/") {
      event.preventDefault();
      event.stopImmediatePropagation();
      toggleLineComment(textarea);
      return;
    }

    if (event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      indentSelection(textarea, event.shiftKey);
      return;
    }

    if (event.key === "Enter" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      const pos = textarea.selectionStart;
      if (pos === textarea.selectionEnd) {
        const val = textarea.value;
        const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
        const before = val.slice(lineStart, pos);
        const after = val.slice(pos, val.indexOf("\n", pos) < 0 ? val.length : val.indexOf("\n", pos));
        const baseIndent = before.match(/^\s*/)[0];
        const opensBlock = /\{\s*$/.test(before);
        const closesBlock = /^\s*\}/.test(after);
        event.preventDefault();
        event.stopImmediatePropagation();
        if (opensBlock && closesBlock) {
          const inner = "\n" + baseIndent + "    ";
          const closing = "\n" + baseIndent;
          textarea.setRangeText(inner + closing, pos, pos, "end");
          const caret = pos + inner.length;
          textarea.setSelectionRange(caret, caret);
        } else {
          const extra = opensBlock ? "    " : "";
          textarea.setRangeText("\n" + baseIndent + extra, pos, pos, "end");
        }
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      }
      return;
    }

    // Auto-dedent when typing `}` on a whitespace-only indented line.
    if (event.key === "}" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const pos = textarea.selectionStart;
      if (pos === textarea.selectionEnd) {
        const val = textarea.value;
        const lineStart = val.lastIndexOf("\n", pos - 1) + 1;
        const before = val.slice(lineStart, pos);
        if (/^(?:    |\t)+$/.test(before)) {
          const dedented = before.replace(/(?:    |\t)$/, "");
          event.preventDefault();
          event.stopImmediatePropagation();
          textarea.setRangeText(dedented + "}", lineStart, pos, "end");
          textarea.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    }
  }, true);

  textarea.addEventListener("blur", () => {
    if (activeSession?.ta === textarea) closeMenu();
  });

  textarea.addEventListener("scroll", () => {
    if (activeSession?.ta === textarea) renderMenu();
  });
}
