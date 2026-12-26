// Keep compilation and user code off the UI thread. Terminating this worker also stops a running program.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
let bundle;
let compiler;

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

class CompileError extends Error {}

async function compile(source) {
  // Retain the compiler's runtime IR cache between runs, but release oversized heaps.
  if (!compiler || compiler.memory.buffer.byteLength > 160 * 1024 * 1024) {
    const instance = await WebAssembly.instantiate(bundle.module);
    compiler = instance.exports;
    for (const [path, text] of Object.entries(bundle.files)) {
      compiler.LinWasmVfsAdd(...write(path), ...write(text));
    }
  }
  const status = Number(compiler.LinWasmCompile(...write(source)));
  const ptr = Number(compiler.LinWasmResultPtr());
  const len = Number(compiler.LinWasmResultLen());
  const bytes = new Uint8Array(compiler.memory.buffer, ptr, len);
  if (status !== 0) throw new CompileError(decoder.decode(bytes));
  return WebAssembly.compile(bytes);
}

async function execute(module) {
  let memory;
  let output = "";
  let size = 0;
  let exitCode = 0;
  const stdout = new TextDecoder();
  const exit = Symbol("WASI exit");
  const program = await WebAssembly.instantiate(module, {
    wasi_snapshot_preview1: {
      fd_write(fd, vectors, count, written) {
        const view = new DataView(memory.buffer);
        let total = 0;
        for (let i = 0; i < count; ++i) {
          const ptr = view.getUint32(vectors + 8 * i, true);
          const len = view.getUint32(vectors + 8 * i + 4, true);
          size += len;
          if (size > 128 * 1024) throw new Error("Output limit exceeded (128 KiB)");
          output += stdout.decode(new Uint8Array(memory.buffer, ptr, len), { stream: true });
          total += len;
        }
        view.setUint32(written, total, true);
        return 0;
      },
      clock_time_get(id, precision, ptr) {
        const ms = id === 0 ? Date.now() : performance.now();
        new DataView(memory.buffer).setBigUint64(ptr, BigInt(Math.floor(ms * 1e6)), true);
        return 0;
      },
      random_get(ptr, len) {
        crypto.getRandomValues(new Uint8Array(memory.buffer, ptr, len));
        return 0;
      },
      proc_exit(code) {
        exitCode = code;
        throw exit;
      }
    }
  });
  memory = program.exports.memory;
  try {
    program.exports._start();
  } catch (error) {
    if (error !== exit) throw error;
  }
  return { stdout: output + stdout.decode(), exitCode };
}

self.onmessage = async ({ data }) => {
  let phase = "loading";
  try {
    bundle ??= await loadBundle();
    phase = "compiling";
    self.postMessage({ phase });
    const start = performance.now();
    const module = await compile(data.source);
    const ready = performance.now();
    phase = "running";
    self.postMessage({ phase });
    const result = await execute(module);
    self.postMessage({
      phase: "done", ...result,
      compileMs: Math.round(ready - start),
      runMs: (performance.now() - ready).toFixed(1)
    });
  } catch (error) {
    if (phase === "compiling" && !(error instanceof CompileError)) compiler = null;
    self.postMessage({ phase, error: error.message || String(error) });
  }
};
