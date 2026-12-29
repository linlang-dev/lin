/*
 * Lin Tier 0 Platform Abstraction Layer (PAL) — Minimal C ABI Contract (12 symbols).
 *
 * Self-contained C99/C11 header with zero POSIX/OS includes. Implement these 12 hooks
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

/* --- Required core memory, console, lifecycle, clock & entropy hooks (10) --- */

/* Allocate `bytes` of zero-initialized memory aligned to `align` (power of two >= OS page size).
 * Returns NULL on allocation failure. */
void* lin_pal_alloc_pages(size_t bytes, size_t align);

/* Release virtual memory previously returned by `lin_pal_alloc_pages`. */
void lin_pal_free_pages(void* ptr, size_t bytes);

/* Write `len` UTF-8 bytes to stdout; returns bytes written (>= 0) or negative error code. */
int64_t lin_pal_write_stdout(const uint8_t* data, size_t len);

/* Write `len` UTF-8 bytes to stderr (diagnostics / panics); returns bytes written or negative error. */
int64_t lin_pal_write_stderr(const uint8_t* data, size_t len);

/* Exit the current process cleanly with status `code`. Must not return. */
void lin_pal_exit(int32_t code);

/* Abort immediately on unrecoverable panic or OOM. Must not return. */
void lin_pal_abort(void);

/* Monotonic timestamp in nanoseconds (non-decreasing). */
int64_t lin_pal_monotonic_ns(void);

/* Unix wall-clock timestamp in nanoseconds since 1970-01-01T00:00:00Z. */
int64_t lin_pal_wall_ns(void);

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

#ifdef __cplusplus
}
#endif

#endif /* LIN_PAL_H */
