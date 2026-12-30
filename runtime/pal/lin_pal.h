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

/* --- Optional Tier 1 Filesystem PAL Contract (8 symbols, opt-in via `-P pal_fs=true`) ---
 *
 * Default `*-custom` targets keep `BuildTarget.HAS_FS == false` and NEVER import any symbol
 * below (preserving the strict 10-symbol Tier 0 pure-memory contract). Passing `-P pal_fs=true`
 * (or `[params] pal_fs = "true"` in `lin.toml`) enables `BuildTarget.HAS_FS == true` on
 * `x86_64-custom` / `aarch64-custom` and backs `std.fs` exclusively with these 8 hooks.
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

/* Portable negative error codes returned by Tier 1 FS hooks (aligned with `std.io.IoErrorKind`). */
#define LIN_PAL_ERR_NOT_FOUND   (-1)
#define LIN_PAL_ERR_PERM        (-2)
#define LIN_PAL_ERR_EXISTS      (-3)
#define LIN_PAL_ERR_IS_DIR      (-4)
#define LIN_PAL_ERR_NOT_DIR     (-5)
#define LIN_PAL_ERR_NOT_EMPTY   (-6)
#define LIN_PAL_ERR_INVALID     (-7)
#define LIN_PAL_ERR_INTR        (-8)
#define LIN_PAL_ERR_OTHER       (-9)
#define LIN_PAL_ERR_PIPE        (-10)
#define LIN_PAL_ERR_UNSUPPORTED (-11)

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

#ifdef __cplusplus
}
#endif

#endif /* LIN_PAL_H */
