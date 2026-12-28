// Shared browser client for the WASM Lin LSP worker (completion, hover, definition, diagnostics, formatting).
import { docUrl, escapeHtml, t } from "./site.js";

let worker = null;
let workerFailed = false;
let nextReqId = 1;
let nextBufId = 1;
const pending = new Map();
const textareaUris = new WeakMap();

function getWorker() {
  if (workerFailed) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./lsp-worker.js", import.meta.url));
    worker.onmessage = ({ data }) => {
      const entry = pending.get(data?.reqId);
      if (!entry) return;
      pending.delete(data.reqId);
      if (data.ok) entry.resolve(data);
      else entry.reject(new Error(data.error || "LSP error"));
    };
    worker.onerror = () => {
      workerFailed = true;
      for (const entry of pending.values()) entry.reject(new Error("LSP worker failed"));
      pending.clear();
      worker?.terminate();
      worker = null;
    };
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

function send(payload) {
  const w = getWorker();
  if (!w) return Promise.resolve(null);
  const reqId = nextReqId++;
  return new Promise((resolve, reject) => {
    pending.set(reqId, { resolve, reject });
    w.postMessage({ ...payload, reqId });
  });
}

export function getLspUri(textarea) {
  if (!textarea) return "file:///workspace/main.lin";
  let uri = textareaUris.get(textarea);
  if (!uri) {
    uri = `file:///workspace/buf_${nextBufId++}.lin`;
    textareaUris.set(textarea, uri);
  }
  return uri;
}

export function offsetToLineCol(text, offset) {
  const clamped = Math.max(0, Math.min(offset, text.length));
  let line = 0;
  let col = 0;
  for (let i = 0; i < clamped; i += 1) {
    if (text[i] === "\n") {
      line += 1;
      col = 0;
    } else {
      col += 1;
    }
  }
  return { line, character: col };
}

export function lineColToOffset(text, line, character) {
  let curLine = 0;
  let i = 0;
  while (i < text.length && curLine < line) {
    if (text[i] === "\n") curLine += 1;
    i += 1;
  }
  const lineEnd = text.indexOf("\n", i);
  const max = lineEnd < 0 ? text.length : lineEnd;
  return Math.min(max, i + Math.max(0, character));
}

export function warmupLsp() {
  return send({ op: "warmup" }).catch(() => null);
}

export async function lspSync(uri, text) {
  try {
    const res = await send({ op: "sync", uri, text });
    return res ? res.diagnostics : null;
  } catch {
    return null;
  }
}

export async function lspComplete(uri, text, line, character) {
  try {
    const res = await send({ op: "completion", uri, text, line, character });
    return res && Array.isArray(res.items) ? res.items : null;
  } catch {
    return null;
  }
}

export async function lspHover(uri, text, line, character) {
  try {
    const res = await send({ op: "hover", uri, text, line, character });
    return res ? res.hover : null;
  } catch {
    return null;
  }
}

export async function lspDefinition(uri, text, line, character) {
  try {
    const res = await send({ op: "definition", uri, text, line, character });
    return res ? res.location : null;
  } catch {
    return null;
  }
}

export async function lspFormat(uri, text) {
  try {
    const res = await send({ op: "format", uri, text });
    return res ? res.formatted : null;
  } catch {
    return null;
  }
}

export function lspClose(uri) {
  return send({ op: "close", uri }).catch(() => null);
}

// Map a VFS URI (e.g. file:///std/json/json.lin) to its API doc and source HTML pages.
export function mapVfsUriToDoc(uri, line0 = 0) {
  if (!uri) return null;
  const clean = uri.replace(/^file:\/\//i, "").replace(/\\/g, "/");
  const m = clean.match(/(?:^|\/)((?:core|std)\/([a-z0-9_]+)\/([a-z0-9_]+\.lin))$/i);
  if (!m) return null;
  const [, relPath, modName, file] = m;
  const pkg = relPath.startsWith("core/") ? "core" : "std";
  const mod = `${pkg}.${modName}`;
  const srcSlug = `${mod}--${file}.html`;
  const lineHash = line0 >= 0 ? `#L${line0 + 1}` : "";
  return {
    mod,
    docHref: docUrl(`${mod}.html`),
    srcHref: docUrl(`src/${srcSlug}${lineHash}`)
  };
}

// Singleton hover tooltip for wavy diagnostic underlines (shared across all editors).
let diagTooltipEl = null;

function ensureDiagTooltip() {
  if (diagTooltipEl) return diagTooltipEl;
  diagTooltipEl = document.createElement("div");
  diagTooltipEl.className = "lin-diag-tooltip";
  diagTooltipEl.setAttribute("role", "tooltip");
  diagTooltipEl.hidden = true;
  document.body.append(diagTooltipEl);
  return diagTooltipEl;
}

function hideDiagTooltip() {
  if (diagTooltipEl) diagTooltipEl.hidden = true;
}

function cleanDiagMessage(raw) {
  return (raw || "").replace(/^(?:line\s+\d+(?::\d+)?:\s*)?(?:error|warning)(?:\[[^\]]+\])?:\s*/i, "");
}

function showDiagTooltip(anchorRect, items) {
  if (!items || items.length === 0) {
    hideDiagTooltip();
    return;
  }
  const tip = ensureDiagTooltip();
  tip.innerHTML = items.map(item => {
    const isErr = item.severity === "error";
    const cls = isErr ? "is-error" : "is-warning";
    const label = isErr ? t("错误", "error") : t("警告", "warning");
    const codeHtml = item.code ? `<span class="lin-diag-tip-code">${escapeHtml(item.code)}</span>` : "";
    const msg = cleanDiagMessage(item.message);
    return `<div class="lin-diag-tip-row ${cls}">
      <div class="lin-diag-tip-head">
        <span class="lin-diag-tip-dot" aria-hidden="true"></span>
        <span class="lin-diag-tip-sev">${label}</span>
        ${codeHtml}
        <span class="lin-diag-tip-loc">L${item.line}:${item.col}</span>
      </div>
      <div class="lin-diag-tip-msg">${escapeHtml(msg)}</div>
    </div>`;
  }).join("");
  tip.hidden = false;
  const pad = 8;
  const r = tip.getBoundingClientRect();
  let left = Math.max(pad, Math.min(anchorRect.left, window.innerWidth - r.width - pad));
  let top = anchorRect.top - r.height - 6;
  if (top < pad) top = anchorRect.bottom + 6;
  if (top + r.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - r.height - pad);
  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
}

// Singleton clickable Problems popover anchored to any editor's `.lin-diag-status` badge.
let diagPanelEl = null;
let diagPanelOwner = null;

function ensureDiagPanel() {
  if (diagPanelEl) return diagPanelEl;
  diagPanelEl = document.createElement("div");
  diagPanelEl.className = "lin-diag-panel";
  diagPanelEl.setAttribute("role", "dialog");
  diagPanelEl.hidden = true;
  document.body.append(diagPanelEl);

  document.addEventListener("mousedown", event => {
    if (!diagPanelEl || diagPanelEl.hidden) return;
    if (diagPanelEl.contains(event.target)) return;
    if (diagPanelOwner?.statusEl?.contains(event.target)) return;
    closeDiagPanel();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && diagPanelEl && !diagPanelEl.hidden) {
      closeDiagPanel();
    }
  });
  return diagPanelEl;
}

function closeDiagPanel() {
  if (diagPanelEl) diagPanelEl.hidden = true;
  if (diagPanelOwner?.statusEl) diagPanelOwner.statusEl.setAttribute("aria-expanded", "false");
  diagPanelOwner = null;
}

function jumpTextareaToOffset(ta, offset, line0) {
  ta.focus();
  const clamped = Math.max(0, Math.min(offset, ta.value.length));
  ta.setSelectionRange(clamped, clamped);
  const lineH = parseFloat(getComputedStyle(ta).lineHeight) || 24;
  ta.scrollTop = Math.max(0, line0 * lineH - ta.clientHeight * 0.35);
  ta.dispatchEvent(new Event("scroll"));
  ta.dispatchEvent(new Event("click"));
}

function renderDiagPanel(owner, items) {
  if (!owner?.statusEl || !items.length) {
    closeDiagPanel();
    return;
  }
  const panel = ensureDiagPanel();
  diagPanelOwner = owner;
  owner.statusEl.setAttribute("aria-expanded", "true");
  const sorted = [...items].sort(
    (a, b) => (a.severity === "error" ? 0 : 1) - (b.severity === "error" ? 0 : 1) || a.start - b.start
  );
  const errs = sorted.filter(x => x.severity === "error").length;
  const warns = sorted.length - errs;
  const summary = [];
  if (errs) summary.push(`${errs} ${t("错误", errs === 1 ? "error" : "errors")}`);
  if (warns) summary.push(`${warns} ${t("警告", warns === 1 ? "warning" : "warnings")}`);

  panel.innerHTML = `
    <div class="lin-diag-panel-head">
      <strong>${t("问题", "Problems")}</strong>
      <span class="lin-diag-panel-count">${escapeHtml(summary.join(" · "))}</span>
      <button type="button" class="lin-diag-panel-close" aria-label="${t("关闭", "Close")}">×</button>
    </div>
    <div class="lin-diag-panel-list">
      ${sorted.map((item, idx) => {
        const isErr = item.severity === "error";
        const cls = isErr ? "is-error" : "is-warning";
        const codeHtml = item.code ? `<span class="lin-diag-tip-code">${escapeHtml(item.code)}</span>` : "";
        return `<button type="button" class="lin-diag-panel-row ${cls}" data-diag-idx="${idx}">
          <span class="lin-diag-tip-dot" aria-hidden="true"></span>
          <span class="lin-diag-panel-body">
            <span class="lin-diag-panel-meta">${codeHtml}<span class="lin-diag-tip-loc">L${item.line}:${item.col}</span></span>
            <span class="lin-diag-panel-msg">${escapeHtml(cleanDiagMessage(item.message))}</span>
          </span>
        </button>`;
      }).join("")}
    </div>
  `;
  panel.querySelector(".lin-diag-panel-close")?.addEventListener("click", closeDiagPanel);
  panel.querySelectorAll("[data-diag-idx]").forEach(btn => {
    btn.addEventListener("click", () => {
      const target = sorted[Number(btn.dataset.diagIdx)];
      closeDiagPanel();
      if (target) jumpTextareaToOffset(owner.textarea, target.start, target.line - 1);
    });
  });

  panel.hidden = false;
  const pad = 8;
  const anchor = owner.statusEl.getBoundingClientRect();
  const r = panel.getBoundingClientRect();
  let left = Math.max(pad, Math.min(anchor.left, window.innerWidth - r.width - pad));
  let top = anchor.top - r.height - 8;
  if (top < pad) top = anchor.bottom + 8;
  if (top + r.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - r.height - pad);
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
}

// Render a transparent aligned overlay showing wavy red/amber underlines for LSP diagnostics.
function renderDiagOverlay(overlayEl, text, diagnostics) {
  if (!overlayEl) return [];
  if (!diagnostics || diagnostics.length === 0) {
    overlayEl.innerHTML = "";
    return [];
  }
  const ranges = [];
  for (const d of diagnostics) {
    const r = d?.range;
    if (!r || !r.start || !r.end) continue;
    const start = lineColToOffset(text, r.start.line, r.start.character);
    let end = lineColToOffset(text, r.end.line, r.end.character);
    if (end <= start) end = Math.min(text.length, start + 1);
    if (start >= text.length) continue;
    ranges.push({
      start,
      end,
      severity: d.severity === 2 ? "warning" : "error",
      code: d.code || "",
      message: d.message || "",
      line: r.start.line + 1,
      col: r.start.character + 1
    });
  }
  // Merge overlapping spans so errors (priority 2) always take precedence over warnings (priority 1).
  const sevArr = new Uint8Array(text.length);
  let maxEnd = 0;
  for (const r of ranges) {
    const prio = r.severity === "error" ? 2 : 1;
    const end = Math.min(text.length, r.end);
    if (end > maxEnd) maxEnd = end;
    for (let i = Math.max(0, r.start); i < end; i += 1) {
      if (prio > sevArr[i]) sevArr[i] = prio;
    }
  }

  let out = "";
  let pos = 0;
  while (pos < maxEnd) {
    const prio = sevArr[pos];
    let end = pos + 1;
    while (end < maxEnd && sevArr[end] === prio) end += 1;
    const chunk = escapeHtml(text.slice(pos, end));
    if (prio === 2) out += `<span class="lin-diag-mark is-error" data-start="${pos}" data-end="${end}">${chunk}</span>`;
    else if (prio === 1) out += `<span class="lin-diag-mark is-warning" data-start="${pos}" data-end="${end}">${chunk}</span>`;
    else out += chunk;
    pos = end;
  }
  if (maxEnd < text.length) out += escapeHtml(text.slice(maxEnd));
  if (text.endsWith("\n")) out += " ";
  overlayEl.innerHTML = out;
  return ranges;
}

export async function formatTextareaWithLsp(textarea) {
  if (!textarea || textarea.readOnly) return false;
  const uri = getLspUri(textarea);
  const formatted = await lspFormat(uri, textarea.value);
  if (!formatted || formatted === textarea.value) return false;
  const prevStart = textarea.selectionStart;
  const prevEnd = textarea.selectionEnd;
  textarea.setRangeText(formatted, 0, textarea.value.length, "preserve");
  const max = formatted.length;
  textarea.setSelectionRange(Math.min(prevStart, max), Math.min(prevEnd, max));
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}

const diagControllers = new WeakMap();

export function attachLspDiagnostics(textarea, highlightEl, options = {}) {
  if (!textarea || !highlightEl) return null;
  if (diagControllers.has(textarea)) return diagControllers.get(textarea);

  const uri = getLspUri(textarea);
  const parent = highlightEl.parentElement;
  let overlay = parent?.querySelector(".lin-diag-overlay");
  if (!overlay && parent) {
    overlay = document.createElement("pre");
    overlay.className = "lin-diag-overlay";
    overlay.setAttribute("aria-hidden", "true");
    highlightEl.insertAdjacentElement("afterend", overlay);
  }

  let latestDiags = [];
  let latestRanges = [];
  let hoveredKey = "";
  let timer = 0;
  let seq = 0;
  let disposed = false;

  const clearHover = () => {
    if (!hoveredKey) return;
    hoveredKey = "";
    hideDiagTooltip();
  };

  const syncScroll = () => {
    if (!overlay) return;
    overlay.scrollTop = textarea.scrollTop;
    overlay.scrollLeft = textarea.scrollLeft;
    clearHover();
  };

  const statusEl = options.statusEl;
  const owner = { textarea, statusEl };

  const togglePanel = () => {
    if (!statusEl || !latestRanges.length) return;
    if (diagPanelOwner === owner && diagPanelEl && !diagPanelEl.hidden) {
      closeDiagPanel();
    } else {
      hideDiagTooltip();
      renderDiagPanel(owner, latestRanges);
    }
  };

  const onStatusKeydown = event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      togglePanel();
    }
  };

  if (statusEl) {
    statusEl.setAttribute("role", "button");
    statusEl.setAttribute("tabindex", "0");
    statusEl.setAttribute("aria-expanded", "false");
    statusEl.addEventListener("click", togglePanel);
    statusEl.addEventListener("keydown", onStatusKeydown);
  }

  function updateStatus() {
    if (options.onDiagnostics) options.onDiagnostics(latestDiags);
    if (!statusEl) return;
    statusEl.classList.remove("is-stale");
    if (!latestDiags.length) {
      statusEl.innerHTML = "";
      statusEl.classList.remove("has-error", "has-warning");
      statusEl.removeAttribute("title");
      statusEl.hidden = true;
      if (diagPanelOwner === owner) closeDiagPanel();
      return;
    }
    const errs = latestDiags.filter(d => d.severity !== 2);
    const warns = latestDiags.filter(d => d.severity === 2);
    const counts = [];
    if (errs.length) counts.push(`${errs.length} ${t("错误", errs.length === 1 ? "error" : "errors")}`);
    if (warns.length) counts.push(`${warns.length} ${t("警告", warns.length === 1 ? "warning" : "warnings")}`);
    statusEl.hidden = false;
    statusEl.classList.toggle("has-error", errs.length > 0);
    statusEl.classList.toggle("has-warning", errs.length === 0 && warns.length > 0);
    statusEl.innerHTML = `<span class="lin-diag-pill-dot" aria-hidden="true"></span><span>${escapeHtml(counts.join(" · "))}</span>`;
    statusEl.title = t("点击查看全部问题详情", "Click to view all problems");
    if (diagPanelOwner === owner && diagPanelEl && !diagPanelEl.hidden) {
      renderDiagPanel(owner, latestRanges);
    }
  }

  async function runSync() {
    if (disposed) return;
    const src = textarea.value;
    if (!src.trim()) {
      latestDiags = [];
      latestRanges = renderDiagOverlay(overlay, src, []);
      clearHover();
      updateStatus();
      return;
    }
    const mySeq = ++seq;
    const diags = await lspSync(uri, src);
    if (disposed || mySeq !== seq || textarea.value !== src || diags === null) return;
    // The problems pill counts errors and warnings. Inactive @When branches
    // arrive as hints (severity 4), with no action required by the learner.
    latestDiags = diags.filter(d => d.severity == null || d.severity <= 2);
    latestRanges = renderDiagOverlay(overlay, src, latestDiags);
    clearHover();
    syncScroll();
    updateStatus();
  }

  function scheduleSync(delay = 320) {
    clearTimeout(timer);
    timer = setTimeout(runSync, delay);
  }

  const onInput = () => {
    // Clear stale underlines immediately on edit, but dim the status pill instead of hiding it to avoid flicker.
    latestRanges = renderDiagOverlay(overlay, textarea.value, []);
    clearHover();
    if (statusEl && !statusEl.hidden) statusEl.classList.add("is-stale");
    scheduleSync(320);
  };
  const onCaret = () => {};
  const onMouseMove = event => {
    if (!overlay || latestRanges.length === 0) {
      clearHover();
      return;
    }
    const x = event.clientX;
    const y = event.clientY;
    const marks = overlay.querySelectorAll(".lin-diag-mark");
    for (const span of marks) {
      const rects = span.getClientRects();
      for (const rect of rects) {
        if (x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 2 && y <= rect.bottom + 5) {
          const s = Number(span.dataset.start);
          const e = Number(span.dataset.end);
          const key = `${s}:${e}`;
          if (key === hoveredKey) return;
          hoveredKey = key;
          const items = latestRanges
            .filter(r => r.start < e && r.end > s)
            .sort((a, b) => (a.severity === "error" ? 0 : 1) - (b.severity === "error" ? 0 : 1) || a.start - b.start);
          showDiagTooltip(rect, items);
          return;
        }
      }
    }
    clearHover();
  };
  const onKeydown = event => {
    clearHover();
    if (event.isComposing) return;
    if (event.shiftKey && event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      event.stopPropagation();
      formatTextareaWithLsp(textarea);
    }
  };

  textarea.addEventListener("input", onInput);
  textarea.addEventListener("scroll", syncScroll);
  textarea.addEventListener("click", onCaret);
  textarea.addEventListener("keyup", onCaret);
  textarea.addEventListener("mousemove", onMouseMove);
  textarea.addEventListener("mouseleave", clearHover);
  textarea.addEventListener("mousedown", clearHover);
  textarea.addEventListener("keydown", onKeydown);

  const ctrl = {
    uri,
    syncNow() {
      clearTimeout(timer);
      return runSync();
    },
    clear() {
      clearTimeout(timer);
      seq += 1;
      latestDiags = [];
      latestRanges = renderDiagOverlay(overlay, "", []);
      clearHover();
      if (diagPanelOwner === owner) closeDiagPanel();
      updateStatus();
    },
    refreshLabels() {
      updateStatus();
    },
    getDiagnostics() {
      return latestDiags;
    },
    dispose() {
      disposed = true;
      clearTimeout(timer);
      clearHover();
      if (diagPanelOwner === owner) closeDiagPanel();
      if (statusEl) {
        statusEl.removeEventListener("click", togglePanel);
        statusEl.removeEventListener("keydown", onStatusKeydown);
      }
      textarea.removeEventListener("input", onInput);
      textarea.removeEventListener("scroll", syncScroll);
      textarea.removeEventListener("click", onCaret);
      textarea.removeEventListener("keyup", onCaret);
      textarea.removeEventListener("mousemove", onMouseMove);
      textarea.removeEventListener("mouseleave", clearHover);
      textarea.removeEventListener("mousedown", clearHover);
      textarea.removeEventListener("keydown", onKeydown);
      diagControllers.delete(textarea);
      if (worker) lspClose(uri);
    }
  };
  diagControllers.set(textarea, ctrl);
  scheduleSync(600);
  return ctrl;
}
