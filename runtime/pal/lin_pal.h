/*
 * Lin Tier 0 Platform Abstraction Layer (PAL) — Minimal C ABI Contract (10 symbols: 8 required + 2 optional).
 *
 * Self-contained C99/C11 header with zero POSIX/OS includes. Implement these 10 hooks
 * in your OS kernel/userland and link against a Lin `--static` library (`libapp.a`)
 * to run Lin's single-threaded GC and pure-GC standard library without modifying the compiler.
 */
#ifndef LIN_PAL_H
#define LIN_PAL_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* --- Required core memory, console, lifecycle, clock & entropy hooks (8) --- */

/* Stream selectors for `lin_pal_write`. */
#define LIN_PAL_STDOUT 1
#define LIN_PAL_STDERR 2

/* Clock selectors for `lin_pal_clock_ns`. */
#define LIN_PAL_CLOCK_MONOTONIC 0
#define LIN_PAL_CLOCK_WALL      1

/* Allocate `bytes` of zero-initialized memory aligned to `align` (power of two >= OS page size).
 * Returns NULL on allocation failure. */
void* lin_pal_alloc_pages(size_t bytes, size_t align);

/* Release virtual memory previously returned by `lin_pal_alloc_pages`. */
void lin_pal_free_pages(void* ptr, size_t bytes);

/* Write `len` UTF-8 bytes to `stream` (`LIN_PAL_STDOUT` or `LIN_PAL_STDERR`);
 * returns bytes written (>= 0) or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_write(int32_t stream, const uint8_t* data, size_t len);

/* Exit the current process cleanly with status `code`. Must not return. */
void lin_pal_exit(int32_t code);

/* Abort immediately on unrecoverable panic or OOM. Must not return. */
void lin_pal_abort(void);

/* Read clock timestamp in nanoseconds:
 * - `LIN_PAL_CLOCK_MONOTONIC`: non-decreasing monotonic nanoseconds (timers / GC pacing)
 * - `LIN_PAL_CLOCK_WALL`: Unix wall-clock nanoseconds since 1970-01-01T00:00:00Z */
int64_t lin_pal_clock_ns(int32_t kind);

/* Fill `dst[0..len)` with cryptographically strong random bytes. Returns 0 on success, non-zero on error. */
int32_t lin_pal_random_bytes(uint8_t* dst, size_t len);

/* Query current thread stack `[low, high)` bounds for GC root scanning.
 * Returns 0 on success; single-threaded targets may set both outputs to 0 and return 0. */
int32_t lin_pal_stack_bounds(uintptr_t* out_low, uintptr_t* out_high);

/* --- Optional cooperative scheduling / sleep hints (2) --- */

/* Yield CPU timeslice hint; safe no-op on single-threaded / single-core targets. */
void lin_pal_yield(void);

/* Sleep for `ns` nanoseconds; safe no-op when timers are unused. */
void lin_pal_sleep_ns(int64_t ns);

/* --- Optional Tier 1 Filesystem PAL Contract (11 symbols, opt-in via `-P pal_fs=true`) ---
 *
 * Default `*-custom` targets keep `BuildTarget.HAS_FS == false` and NEVER import any symbol
 * below (preserving the strict 10-symbol Tier 0 pure-memory contract). Passing `-P pal_fs=true`
 * (or `[params] pal_fs = "true"` in `lin.toml`) enables `BuildTarget.HAS_FS == true` on
 * `x86_64-custom` / `aarch64-custom` and backs `std.fs` exclusively with these 11 hooks.
 */

/* Portable open mode flag bits for `lin_pal_fs_open`. */
#define LIN_PAL_FS_READ   0x01u
#define LIN_PAL_FS_WRITE  0x02u
#define LIN_PAL_FS_CREATE 0x04u
#define LIN_PAL_FS_TRUNC  0x08u
#define LIN_PAL_FS_APPEND 0x10u

/* Portable entry kind values written to `*out_kind` by `lin_pal_fs_stat`. */
#define LIN_PAL_FS_KIND_FILE    1
#define LIN_PAL_FS_KIND_DIR     2
#define LIN_PAL_FS_KIND_SYMLINK 3
#define LIN_PAL_FS_KIND_OTHER   4

/* Portable seek origin values for `lin_pal_fs_seek`. */
#define LIN_PAL_SEEK_SET 0
#define LIN_PAL_SEEK_CUR 1
#define LIN_PAL_SEEK_END 2

/* Portable negative error codes shared across all Tier 1 PAL domains (aligned with `std.io.IoErrorKind`). */
#define LIN_PAL_ERR_NOT_FOUND    (-1)
#define LIN_PAL_ERR_PERM         (-2)
#define LIN_PAL_ERR_EXISTS       (-3)
#define LIN_PAL_ERR_IS_DIR       (-4)
#define LIN_PAL_ERR_NOT_DIR      (-5)
#define LIN_PAL_ERR_NOT_EMPTY    (-6)
#define LIN_PAL_ERR_INVALID      (-7)
#define LIN_PAL_ERR_INTR         (-8)
#define LIN_PAL_ERR_OTHER        (-9)
#define LIN_PAL_ERR_PIPE         (-10)
#define LIN_PAL_ERR_UNSUPPORTED  (-11)
#define LIN_PAL_ERR_TIMED_OUT    (-12)
#define LIN_PAL_ERR_WOULD_BLOCK  (-13)
#define LIN_PAL_ERR_CONN_RESET   (-14)
#define LIN_PAL_ERR_CONN_REFUSED (-15)
#define LIN_PAL_ERR_ADDR_IN_USE  (-16)

/* Open UTF-8 `path[0..path_len)` (not required to be NUL-terminated) with `LIN_PAL_FS_*` flags.
 * Returns an opaque non-negative handle (>= 0) on success, or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_fs_open(const uint8_t* path, size_t path_len, uint32_t flags);

/* Read up to `cap` bytes from `handle` into `dst`.
 * Returns bytes read (>= 0, 0 on EOF) or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_fs_read(int64_t handle, uint8_t* dst, size_t cap);

/* Write up to `len` bytes from `src` to `handle`.
 * Returns bytes written (>= 0) or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_fs_write(int64_t handle, const uint8_t* src, size_t len);

/* Close an open file handle. Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_fs_close(int64_t handle);

/* Query metadata for `path[0..path_len)`. Follows symlinks iff `follow_links != 0`.
 * Writes byte size to `*out_size` (may be NULL) and `LIN_PAL_FS_KIND_*` to `*out_kind` (may be NULL).
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_fs_stat(const uint8_t* path, size_t path_len, int32_t follow_links,
                        int64_t* out_size, int64_t* out_kind);

/* List directory entry names (excluding "." and "..") into `buf[0..buf_cap)` as concatenated
 * NUL-terminated UTF-8 strings (`name1\0name2\0...`).
 * Returns bytes written (<= buf_cap) on success, required size > (int64_t)buf_cap if `buf` is NULL
 * or too small (caller resizes and retries), or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_fs_readdir(const uint8_t* path, size_t path_len, uint8_t* buf, size_t buf_cap);

/* Create a single directory at `path[0..path_len)` (non-recursive).
 * Returns 0 on success or negative `LIN_PAL_ERR_*` (`LIN_PAL_ERR_EXISTS` if already present). */
int32_t lin_pal_fs_mkdir(const uint8_t* path, size_t path_len);

/* Remove a file, symlink, or empty directory at `path[0..path_len)`.
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_fs_remove(const uint8_t* path, size_t path_len);

/* Atomically rename/move `from[0..from_len)` to `to[0..to_len)` (replacing `to` if it exists).
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_fs_rename(const uint8_t* from, size_t from_len, const uint8_t* to, size_t to_len);

/* Reposition file offset of `handle` by `offset` bytes relative to `whence` (`LIN_PAL_SEEK_*`).
 * Returns the new absolute byte offset (>= 0) on success, or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_fs_seek(int64_t handle, int64_t offset, int32_t whence);

/* Flush buffered file data and metadata for `handle` to persistent storage.
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_fs_sync(int64_t handle);

/* --- Optional Tier 1 Process PAL Contract (9 symbols, opt-in via `-P pal_process=true`) ---
 *
 * Default `*-custom` targets keep `BuildTarget.HAS_PROCESS == false` and NEVER import any symbol
 * below (preserving the strict 10-symbol Tier 0 pure-memory contract). Passing `-P pal_process=true`
 * (or `[params] pal_process = "true"` in `lin.toml`) enables `BuildTarget.HAS_PROCESS == true` on
 * `x86_64-custom` / `aarch64-custom` and backs `std.os` + `std.process` exclusively with these 9 hooks
 * (child stdio pipes reuse `lin_pal_fs_{read,write,close}` only when `-P pal_fs=true` is also enabled).
 */

/* Portable stdio redirection modes packed into `stdio_flags` for `lin_pal_proc_spawn`:
 *   bits [1:0] = stdin, bits [3:2] = stdout, bits [5:4] = stderr. */
#define LIN_PAL_STDIO_INHERIT      0u
#define LIN_PAL_STDIO_PIPED        1u
#define LIN_PAL_STDIO_NULL         2u
#define LIN_PAL_STDIO_STDIN_SHIFT  0u
#define LIN_PAL_STDIO_STDOUT_SHIFT 2u
#define LIN_PAL_STDIO_STDERR_SHIFT 4u
#define LIN_PAL_STDIO_MASK         0x3u

/* Query process argv into `buf[0..cap)` as concatenated NUL-terminated UTF-8 strings (`arg0\0arg1\0...`).
 * Returns bytes written (<= cap) on success, required size > (int64_t)cap if `buf` is NULL or too small
 * (caller resizes and retries), or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_proc_args(uint8_t* buf, size_t cap);

/* Query process environment into `dst[0..cap)`:
 * - If `key != NULL`: look up `key[0..key_len)` and write its value bytes (without trailing NUL).
 *   Returns value length (<= cap) on success, required length > (int64_t)cap if too small,
 *   `LIN_PAL_ERR_NOT_FOUND` if unset, or another negative `LIN_PAL_ERR_*`.
 * - If `key == NULL`: enumerate all entries as concatenated `KEY=VAL\0...` strings.
 *   Returns bytes written (<= cap), required size > (int64_t)cap if too small, or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_proc_env(const uint8_t* key, size_t key_len, uint8_t* dst, size_t cap);

/* Query current working directory UTF-8 bytes into `dst[0..cap)` (without trailing NUL).
 * Returns length (<= cap) on success, required length > (int64_t)cap if too small, or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_proc_getcwd(uint8_t* dst, size_t cap);

/* Change current working directory to `path[0..path_len)` (not required to be NUL-terminated).
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_proc_chdir(const uint8_t* path, size_t path_len);

/* Set or unset an environment variable for the current process:
 * - If `val != NULL`: set `key[0..key_len)` to `val[0..val_len)` (overwriting any existing value).
 * - If `val == NULL`: unset `key[0..key_len)` (no-op if not present).
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_proc_setenv(const uint8_t* key, size_t key_len, const uint8_t* val, size_t val_len);

/* Read up to `cap` bytes from standard input into `dst`.
 * Returns bytes read (>= 0, 0 on EOF) or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_proc_read_stdin(uint8_t* dst, size_t cap);

/* Spawn child process with `nul_argv[0..argv_bytes)` (`arg0\0arg1\0...`, `arg0` is program),
 * optional `cwd[0..cwd_len)` (`cwd == NULL || cwd_len == 0` inherits parent cwd),
 * optional `nul_env[0..env_bytes)` (`nul_env == NULL` inherits parent env; non-NULL sets exact
 * child env as concatenated `KEY=VAL\0...` strings, with `env_bytes == 0` specifying an empty env),
 * packed `stdio_flags`, and optional `out_pipes3[3]` (`[stdin_wr, stdout_rd, stderr_rd]`, `-1` for
 * non-piped streams; piped handles are compatible with `lin_pal_fs_{read,write,close}`).
 * Returns opaque non-negative child handle (>= 0) on success, or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_proc_spawn(const uint8_t* nul_argv, size_t argv_bytes,
                           const uint8_t* cwd, size_t cwd_len,
                           const uint8_t* nul_env, size_t env_bytes,
                           uint32_t stdio_flags, int64_t* out_pipes3);

/* Wait for child `handle`.
 * - `nonblock == 0`: block until exit; returns 0 (writing exit code to `*out_exit_code` if non-NULL
 *   and releasing `handle`) or negative `LIN_PAL_ERR_*`.
 * - `nonblock != 0`: non-blocking poll; returns 0 if exited (`*out_exit_code` written and `handle` released),
 *   `LIN_PAL_ERR_WOULD_BLOCK` if still running, or another negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_proc_wait(int64_t handle, int32_t nonblock, int32_t* out_exit_code);

/* Forcefully terminate child `handle` (e.g. SIGKILL). Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_proc_kill(int64_t handle);

/* --- Optional Tier 1 Threads PAL Contract (7 symbols, opt-in via `-P pal_threads=true`) ---
 *
 * Default `*-custom` targets keep `BuildTarget.HAS_THREADS == false` and NEVER import any symbol
 * below (preserving the strict 10-symbol Tier 0 pure-memory contract and zero `PT_TLS`).
 * Passing `-P pal_threads=true` (or `[params] pal_threads = "true"` in `lin.toml`) enables
 * `BuildTarget.HAS_THREADS == true` on `x86_64-custom` / `aarch64-custom` and drives Lin's
 * M:N scheduler, concurrent tri-color GC, `@ThreadLocal` storage (zero `PT_TLS`), and
 * `spawn` / `Channel` / `Mutex` / `std.sync` exclusively through these 7 hooks.
 */

/* Spawn an OS thread executing `entry(arg)`. `stack_bytes == 0` uses the host default stack size.
 * Returns an opaque positive handle (>= 1) on success, or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_thread_spawn(void (*entry)(void*), void* arg, size_t stack_bytes);

/* Block until thread `handle` exits and release its handle.
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_thread_join(int64_t handle);

/* Return the number of online logical CPUs (>= 1) for scheduler worker sizing. */
int32_t lin_pal_cpu_count(void);

/* Atomically compare `*addr == expected` and sleep until woken by `lin_pal_futex_wake` or
 * `timeout_ns` nanoseconds elapse (`timeout_ns < 0` waits indefinitely; `timeout_ns == 0`
 * polls without blocking). Returns 0 on wakeup or value mismatch (spurious wakeups allowed),
 * `LIN_PAL_ERR_TIMED_OUT` on timeout, or another negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_futex_wait(const int64_t* addr, int64_t expected, int64_t timeout_ns);

/* Wake up to `count` threads waiting on `addr` (`count <= 0` wakes all waiters).
 * Returns the number of woken waiters (>= 0) or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_futex_wake(const int64_t* addr, int32_t count);

/* Read per-thread opaque pointer stored in TLS `slot` (slots 0..63; initial value NULL).
 * Slot 0 is reserved by the compiler for Lin `@ThreadLocal` globals (zero `PT_TLS` required). */
void* lin_pal_tls_get(uint32_t slot);

/* Write per-thread opaque pointer `val` into TLS `slot` (slots 0..63). */
void lin_pal_tls_set(uint32_t slot, void* val);

/* --- Optional Tier 1 Networking PAL Contract (10 symbols, opt-in via `-P pal_net=true`) ---
 *
 * Default `*-custom` targets keep `BuildTarget.HAS_NET == false` and NEVER import any symbol
 * below (preserving the strict 10-symbol Tier 0 pure-memory contract). Passing `-P pal_net=true`
 * (or `[params] pal_net = "true"` in `lin.toml`) enables `BuildTarget.HAS_NET == true` on
 * `x86_64-custom` / `aarch64-custom` and backs `std.net` / `std.tls` / `std.http` exclusively
 * with these 10 hooks (works single-threaded without `pal_threads` or `pal_fs`).
 */

/* Address families for `lin_pal_addr.family`. */
#define LIN_PAL_AF_UNSPEC 0u
#define LIN_PAL_AF_INET   4u
#define LIN_PAL_AF_INET6  6u

/* Protocol and address-family flags for `lin_pal_net_open`. */
#define LIN_PAL_NET_TCP  0x01u
#define LIN_PAL_NET_UDP  0x02u
#define LIN_PAL_NET_IPV4 0x04u
#define LIN_PAL_NET_IPV6 0x08u

/* Socket options and half-close operations for `lin_pal_net_setopt`. */
#define LIN_PAL_SOCKOPT_NODELAY        1u
#define LIN_PAL_SOCKOPT_KEEPALIVE      2u
#define LIN_PAL_SOCKOPT_REUSEADDR      3u
#define LIN_PAL_SOCKOPT_V6ONLY         4u
#define LIN_PAL_SOCKOPT_SHUTDOWN_READ  5u
#define LIN_PAL_SOCKOPT_SHUTDOWN_WRITE 6u
#define LIN_PAL_SOCKOPT_SHUTDOWN_BOTH  7u

/* Readiness event bitmask flags for `lin_pal_poll_item`. */
#define LIN_PAL_POLL_IN  0x01u
#define LIN_PAL_POLL_OUT 0x02u
#define LIN_PAL_POLL_ERR 0x04u
#define LIN_PAL_POLL_HUP 0x08u

/* Fixed 20-byte portable IPv4/IPv6 endpoint address (network byte order `port_be` and `ip`).
 * - `family == LIN_PAL_AF_INET`  (4): IPv4 octets in `ip[0..3]`, `ip[4..15]` zeroed.
 * - `family == LIN_PAL_AF_INET6` (6): IPv6 octets in `ip[0..15]`. */
typedef struct lin_pal_addr {
	uint8_t family;
	uint8_t pad;
	uint16_t port_be;
	uint8_t ip[16];
} lin_pal_addr;

/* Portable readiness poll descriptor for `lin_pal_net_poll` (16 bytes). */
typedef struct lin_pal_poll_item {
	int64_t sock;
	uint32_t events;
	uint32_t revents;
} lin_pal_poll_item;

/* Open a TCP or UDP socket (`LIN_PAL_NET_TCP|UDP` combined with `LIN_PAL_NET_IPV4|IPV6`).
 * Returns opaque non-negative handle (>= 0) on success or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_net_open(uint32_t proto_flags);

/* Bind `sock` to `addr`; if `backlog >= 0`, also transition `sock` to listening state (`backlog < 0`: bind only).
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_net_bind_listen(int64_t sock, const lin_pal_addr* addr, int32_t backlog);

/* Accept an incoming connection on `listener`, optionally writing the peer endpoint to `out_peer`.
 * `timeout_ns`: `< 0` non-blocking (`LIN_PAL_ERR_WOULD_BLOCK`), `0` infinite wait, `> 0` wait up to `timeout_ns` ns.
 * Returns accepted socket handle (>= 0) on success or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_net_accept(int64_t listener, lin_pal_addr* out_peer, int64_t timeout_ns);

/* Connect `sock` to `addr` (`timeout_ns`: `< 0` non-blocking, `0` infinite, `> 0` timeout in ns).
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_net_connect(int64_t sock, const lin_pal_addr* addr, int64_t timeout_ns);

/* Receive up to `cap` bytes from `sock` into `dst`, optionally writing sender endpoint to `out_from`
 * (for UDP `recvfrom`; pass NULL for connected TCP/UDP `recv`).
 * `timeout_ns`: `< 0` non-blocking (`LIN_PAL_ERR_WOULD_BLOCK`), `0` infinite, `> 0` timeout in ns.
 * Returns bytes read (>= 0, 0 on TCP EOF) or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_net_recv(int64_t sock, uint8_t* dst, size_t cap, lin_pal_addr* out_from, int64_t timeout_ns);

/* Send up to `len` bytes from `src` on `sock`, optionally specifying destination `to`
 * (for UDP `sendto`; pass NULL for connected TCP/UDP `send`).
 * `timeout_ns`: `< 0` non-blocking, `0` infinite, `> 0` timeout in ns.
 * Returns bytes sent (>= 0) or negative `LIN_PAL_ERR_*`. */
int64_t lin_pal_net_send(int64_t sock, const uint8_t* src, size_t len, const lin_pal_addr* to, int64_t timeout_ns);

/* Configure socket option or half-close (`LIN_PAL_SOCKOPT_*`). Returns 0 or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_net_setopt(int64_t sock, uint32_t opt, int64_t val);

/* Query local (`peer == 0`) or remote (`peer != 0`) endpoint of `sock` into `out_addr`.
 * Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_net_getaddr(int64_t sock, int32_t peer, lin_pal_addr* out_addr);

/* Close `sock`. Returns 0 on success or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_net_close(int64_t sock);

/* Wait for readiness on `items[0..count)` (`timeout_ns`: `< 0` infinite, `0` immediate poll, `> 0` ns).
 * Writes `LIN_PAL_POLL_*` bits to each `items[i].revents`.
 * Returns number of ready descriptors (>= 0) or negative `LIN_PAL_ERR_*`. */
int32_t lin_pal_net_poll(lin_pal_poll_item* items, size_t count, int64_t timeout_ns);

#ifdef __cplusplus
}
#endif

#endif /* LIN_PAL_H */
