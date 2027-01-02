# Lin Compute / GC / I/O Benchmark Suite

This directory hosts **22 single-file benchmarks** (**15 regular benchmarks** — the canonical **8-benchmark Compute / GC / I/O core suite** plus **7 specialized subsystem benchmarks** — and **7 `@NoGc` counterparts**) alongside the **`hot_update/`** benchmark directory. It is maintained for:

1. **Lin release-over-release optimization tracking** (compiler codegen, escape analysis, SIMD, GC allocator/collector, netpoll, and stdlib I/O).
2. **Ongoing Lin / Cangjie / Go / Rust cross-language performance and peak-memory (RSS) comparison** using identical workloads, anti-DCE checksums, and reproducible build/measurement protocols.

## Suite Matrix (8 Benchmarks)

| # | Category | Benchmark | Workload & Parameters | Expected Checksum / Verification |
|---|---|---|---|---|
| 1 | Compute | [`sieve.lin`](sieve.lin) | Sieve of Eratosthenes, `N = 2,000,000` | `primes = 148933`, `sum = 142913828922` |
| 2 | Compute | [`matmul.lin`](matmul.lin) | `256 x 256` `F64` matrix multiplication (Scalar + `F64x2` SIMD) | `|sum_scalar - sum_simd| < 0.0001` and `sum_scalar > 1e6` |
| 3 | Compute | [`fib.lin`](fib.lin) | Naive recursive `Fib(40)` (`core.hint.BlackBox` input/output) | `result = 102334155` |
| 4 | GC | [`binary_trees.lin`](binary_trees.lin) | Benchmarks Game `binary-trees` (`minDepth = 4`, `maxDepth = 16`, `stretchDepth = 17`) | `stretchCheck = 262143`, `longCheck = 131071` |
| 5 | GC | [`gc_churn.lin`](gc_churn.lin) | `2,000,000` short-lived heap `box` objects via 64-slot ring | `checksum = 2001789982848`, `alloc_count >= 2000000` |
| 6 | GC | [`gc_graph.lin`](gc_graph.lin) | `200,000` live cyclic/cross-linked `box` graph nodes + `500,000` temp `box` objects | `graph_checksum = 307162080`, `temp_checksum = 125447649056`, `errors = 0`, `alloc_count >= 700000` |
| 7 | I/O | [`file_io.lin`](file_io.lin) | Sequential `64 MiB` (`1024 x 64 KiB`) write + read in `std.os.TempDir()` with `defer` cleanup | `bytes = 67108864`, `write_checksum == read_checksum == 8556445696` |
| 8 | I/O | [`tcp_echo.lin`](tcp_echo.lin) | Loopback `127.0.0.1:0` (`TCP_NODELAY`) echo server (`spawn`) + client, `20,000 x 1 KiB` round-trips | `total_bytes = server_bytes = 20480000`, `checksum = 2613977680` |

Alongside the **8 canonical core suite benchmarks** above, this directory includes **7 specialized subsystem benchmarks** ([`fannkuch.lin`](fannkuch.lin), [`nbody.lin`](nbody.lin), [`chan_ring.lin`](chan_ring.lin), [`json.lin`](json.lin), [`crypto.lin`](crypto.lin), [`map_str.lin`](map_str.lin), [`sched_contention.lin`](sched_contention.lin)) for a total of **15 regular benchmarks**, plus **7 `@NoGc` counterparts** ([`fib_nogc.lin`](fib_nogc.lin), [`sieve_nogc.lin`](sieve_nogc.lin), [`matmul_nogc.lin`](matmul_nogc.lin), [`binary_trees_nogc.lin`](binary_trees_nogc.lin), [`fannkuch_nogc.lin`](fannkuch_nogc.lin), [`nbody_nogc.lin`](nbody_nogc.lin), [`chan_ring_nogc.lin`](chan_ring_nogc.lin)) for direct `Lin (GC)` vs `Lin (@NoGc)` comparisons — totaling **22 single-file benchmarks + `hot_update/`**.

## Output & Exit Code Contract

Every benchmark in the 8-benchmark suite follows a uniform contract:

- **Exit status**: returns `0` iff all workload counts and anti-DCE checksums match; returns `1` on any mismatch or I/O error.
- **Timing line**: prints `elapsed_ms=<ms>` (plus phase metrics such as `scalar_ms`/`simd_ms` for `matmul`, `write_ms`/`read_ms` for `file_io`, and `msg_per_sec` for `tcp_echo`).
- **GC telemetry** (all suite benchmarks using `std.runtime.ReadGcStats()`): prints
  `gc_cycles=<n> total_alloc_bytes=<bytes> live_bytes=<bytes> total_pause_ns=<ns>`.

## Building & Running (`--opt speed`)

Build each benchmark with full speed optimizations (`--opt speed`) and run the resulting native executable:

### Linux / macOS / WSL

```bash
OUT_DIR="${TMPDIR:-/tmp}/lin-bench"
mkdir -p "$OUT_DIR"
for name in sieve matmul fib binary_trees gc_churn gc_graph file_io tcp_echo; do
  lin build --opt speed -o "${OUT_DIR}/${name}" "benchmarks/${name}.lin"
  "${OUT_DIR}/${name}"
done
```

### Windows (PowerShell)

```powershell
$outDir = Join-Path $env:TEMP 'lin-bench'
New-Item -ItemType Directory -Force $outDir | Out-Null
foreach ($name in @('sieve', 'matmul', 'fib', 'binary_trees', 'gc_churn', 'gc_graph', 'file_io', 'tcp_echo')) {
  lin build --opt speed -o (Join-Path $outDir "${name}.exe") "benchmarks/${name}.lin"
  & (Join-Path $outDir "${name}.exe")
}
```

## Measuring Elapsed Time & Peak RSS (`ru_maxrss`)

When recording baselines or running Lin / Cangjie / Go / Rust cross-language comparisons, capture both wall-clock latency (`elapsed_ms`) and process peak resident memory (peak RSS):

### Linux / WSL (`/usr/bin/time -v`)

```bash
/usr/bin/time -v "${TMPDIR:-/tmp}/lin-bench/gc_graph"
# Read:
#   Elapsed (wall clock) time
#   Maximum resident set size (kbytes)   # ru_maxrss (KiB on Linux)
```

### macOS (`/usr/bin/time -l`)

```bash
/usr/bin/time -l "${TMPDIR:-/tmp}/lin-bench/gc_graph"
# Read:
#   real time
#   maximum resident set size            # ru_maxrss (bytes on macOS)
```

### Windows PowerShell (`PeakWorkingSet64`)

```powershell
$psi = [System.Diagnostics.ProcessStartInfo]::new((Join-Path $env:TEMP 'lin-bench\gc_graph.exe'))
$psi.UseShellExecute = $false
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$proc = [System.Diagnostics.Process]::Start($psi)
$peakBytes = 0L
while (-not $proc.HasExited) {
  $proc.Refresh()
  if ($proc.PeakWorkingSet64 -gt $peakBytes) { $peakBytes = $proc.PeakWorkingSet64 }
  Start-Sleep -Milliseconds 5
}
$proc.Refresh()
if ($proc.PeakWorkingSet64 -gt $peakBytes) { $peakBytes = $proc.PeakWorkingSet64 }
$sw.Stop()
"exit=$($proc.ExitCode) wall_ms=$($sw.ElapsedMilliseconds) peak_rss_mb=$([math]::Round($peakBytes / 1MB, 2))"
```

## Cross-Language Comparison Protocol (Lin / Cangjie / Go / Rust)

To keep Lin vs. Cangjie vs. Go vs. Rust comparisons apples-to-apples over time:

1. **Identical parameters & checksums**: mirror the exact problem sizes, graph topology, payload sizes, and anti-DCE checksums listed in the table above.
2. **Heap-allocation fidelity**: for `gc_churn` and `gc_graph`, ensure short-lived objects are genuinely heap-allocated (e.g., via the 64-slot escaping ring) rather than eliminated by stack promotion or dead-code elimination.
3. **Comparable optimization flags**:
   - Lin: `lin build --opt speed` (optionally `--cpu native` for host ISA comparison)
   - Cangjie: `cjc -O2`
   - Go: `go build` (default release optimization; optionally `GOAMD64=v3` for host ISA comparison; record `GOGC` / `GOMEMLIMIT` if customized)
   - Rust: `cargo build --release` (or `rustc -C opt-level=3`, optionally `-C target-cpu=native`)
4. **Same I/O semantics**: set `TCP_NODELAY = true` on both endpoints in `tcp_echo`, use `64 KiB` sequential chunks in `file_io` without forced `fsync`, and delete temporary files before exiting.
5. **Statistical stability**: run at least 1 warmup run followed by 5 timed runs on an idle machine, reporting median `elapsed_ms`, min/max spread, and peak RSS (`MiB`).
