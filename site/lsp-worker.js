// Dedicated Web Worker hosting the WASM32 Lin compiler in LSP mode.
// Kept separate from playground-worker.js so terminating runaway user code never drops LSP caches.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const MAX_HEAP_BYTES = 180 * 1024 * 1024;
const ROOT_URI = "file:///workspace";

let bundle = null;
let compiler = null;
let nextRpcId = 1;
const openDocs = new Map(); // uri -> text
const docDiags = new Map(); // uri -> Array<Diagnostic>

async function loadBundle() {
  const [wasm, vfs] = await Promise.all(
    ["lin-compiler.wasm", "vfs.json"].map(name => fetch(name, { cache: "no-cache" }))
  );
  for (const response of [wasm, vfs]) {
    if (!response.ok) throw new Error(`${response.status} ${new URL(response.url).pathname}`);
  }
  const [module, files] = await Promise.all([WebAssembly.compileStreaming(wasm), vfs.json()]);
  return { module, files };
}

function write(text) {
  const bytes = encoder.encode(text);
  const ptr = compiler.LinWasmAlloc(BigInt(bytes.length));
  new Uint8Array(compiler.memory.buffer, Number(ptr), bytes.length).set(bytes);
  return [ptr, BigInt(bytes.length)];
}

function callLsp(payload) {
  const msg = JSON.stringify(payload);
  const status = Number(compiler.LinWasmLsp(...write(msg)));
  const ptr = Number(compiler.LinWasmResultPtr());
  const len = Number(compiler.LinWasmResultLen());
  const raw = decoder.decode(new Uint8Array(compiler.memory.buffer, ptr, len));
  if (status !== 0) throw new Error(raw || "LinWasmLsp failed");
  return raw ? JSON.parse(raw) : [];
}

async function ensureCompiler() {
  bundle ??= await loadBundle();
  if (compiler && compiler.memory.buffer.byteLength <= MAX_HEAP_BYTES) return compiler;

  const instance = await WebAssembly.instantiate(bundle.module);
  compiler = instance.exports;
  if (typeof compiler.LinWasmLsp !== "function") {
    throw new Error("lin-compiler.wasm does not export LinWasmLsp");
  }
  for (const [path, text] of Object.entries(bundle.files)) {
    compiler.LinWasmVfsAdd(...write(path), ...write(text));
  }
  callLsp({
    jsonrpc: "2.0",
    id: nextRpcId++,
    method: "initialize",
    params: { rootUri: ROOT_URI, capabilities: {} }
  });
  for (const [uri, text] of openDocs.entries()) {
    const msgs = callLsp({
      jsonrpc: "2.0",
      method: "textDocument/didOpen",
      params: { textDocument: { uri, languageId: "lin", version: 1, text } }
    });
    docDiags.set(uri, extractDiagnostics(msgs) || []);
  }
  return compiler;
}

function extractDiagnostics(messages) {
  for (const m of messages) {
    if (m && m.method === "textDocument/publishDiagnostics" && m.params) {
      return m.params.diagnostics || [];
    }
  }
  return null;
}

function findRpcResult(messages, id) {
  for (const m of messages) {
    if (m && m.id === id) return m.result ?? null;
  }
  return null;
}

function syncDoc(uri, text) {
  if (!uri || typeof text !== "string") return null;
  const isOpen = openDocs.has(uri);
  if (isOpen && openDocs.get(uri) === text) return docDiags.get(uri) ?? [];
  openDocs.set(uri, text);
  if (!isOpen) {
    const msgs = callLsp({
      jsonrpc: "2.0",
      method: "textDocument/didOpen",
      params: { textDocument: { uri, languageId: "lin", version: 1, text } }
    });
    const diags = extractDiagnostics(msgs) || [];
    docDiags.set(uri, diags);
    return diags;
  }
  const msgs = callLsp({
    jsonrpc: "2.0",
    method: "textDocument/didChange",
    params: {
      textDocument: { uri, version: Date.now() },
      contentChanges: [{ text }]
    }
  });
  const diags = extractDiagnostics(msgs) || [];
  docDiags.set(uri, diags);
  return diags;
}

self.onmessage = async ({ data }) => {
  const { reqId, op, uri, text, line, character } = data || {};
  try {
    await ensureCompiler();
    if (op === "warmup") {
      self.postMessage({ reqId, ok: true });
      return;
    }
    if (op === "close") {
      if (uri && openDocs.has(uri)) {
        openDocs.delete(uri);
        docDiags.delete(uri);
        callLsp({
          jsonrpc: "2.0",
          method: "textDocument/didClose",
          params: { textDocument: { uri } }
        });
      }
      self.postMessage({ reqId, ok: true });
      return;
    }
    if (op === "sync") {
      const diagnostics = syncDoc(uri, text);
      self.postMessage({ reqId, ok: true, diagnostics });
      return;
    }
    if (op === "completion") {
      const diagnostics = typeof text === "string" ? syncDoc(uri, text) : null;
      const id = nextRpcId++;
      const msgs = callLsp({
        jsonrpc: "2.0",
        id,
        method: "textDocument/completion",
        params: { textDocument: { uri }, position: { line, character } }
      });
      const items = findRpcResult(msgs, id) || [];
      self.postMessage({ reqId, ok: true, items, diagnostics });
      return;
    }
    if (op === "hover") {
      if (typeof text === "string") syncDoc(uri, text);
      const id = nextRpcId++;
      const msgs = callLsp({
        jsonrpc: "2.0",
        id,
        method: "textDocument/hover",
        params: { textDocument: { uri }, position: { line, character } }
      });
      const result = findRpcResult(msgs, id);
      const hover = result && result.contents ? result.contents.value || "" : null;
      self.postMessage({ reqId, ok: true, hover });
      return;
    }
    if (op === "definition") {
      if (typeof text === "string") syncDoc(uri, text);
      const id = nextRpcId++;
      const msgs = callLsp({
        jsonrpc: "2.0",
        id,
        method: "textDocument/definition",
        params: { textDocument: { uri }, position: { line, character } }
      });
      const result = findRpcResult(msgs, id);
      const location = result && result.uri
        ? { uri: result.uri, line: result.range?.start?.line ?? 0, character: result.range?.start?.character ?? 0 }
        : null;
      self.postMessage({ reqId, ok: true, location });
      return;
    }
    if (op === "format") {
      if (typeof text === "string") syncDoc(uri, text);
      const id = nextRpcId++;
      const msgs = callLsp({
        jsonrpc: "2.0",
        id,
        method: "textDocument/formatting",
        params: { textDocument: { uri }, options: { tabSize: 4, insertSpaces: true } }
      });
      const edits = findRpcResult(msgs, id);
      const formatted = Array.isArray(edits) && edits.length > 0 ? edits[0].newText : null;
      self.postMessage({ reqId, ok: true, formatted });
      return;
    }
    self.postMessage({ reqId, ok: false, error: `Unknown op: ${op}` });
  } catch (error) {
    const wasReady = Boolean(compiler);
    compiler = null;
    if (!wasReady) bundle = null;
    self.postMessage({ reqId, ok: false, error: error.message || String(error) });
  }
};
