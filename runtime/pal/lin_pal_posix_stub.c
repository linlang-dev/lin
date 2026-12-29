/*
 * Reference POSIX implementation of Lin's 12-symbol Tier 0 PAL contract (`lin_pal.h`).
 * Intended as a ~65-line starting template for custom / new OS porters.
 */
#define _POSIX_C_SOURCE 200809L
#include "lin_pal.h"

#include <fcntl.h>
#include <sched.h>
#include <stdlib.h>
#include <sys/mman.h>
#include <time.h>
#include <unistd.h>

#ifndef MAP_ANON
#define MAP_ANON MAP_ANONYMOUS
#endif

void* lin_pal_alloc_pages(size_t bytes, size_t align) {
	if (bytes == 0) {
		return NULL;
	}
	size_t req = bytes + (align > 4096 ? align : 0);
	void* raw = mmap(NULL, req, PROT_READ | PROT_WRITE, MAP_PRIVATE | MAP_ANON, -1, 0);
	if (raw == MAP_FAILED) {
		return NULL;
	}
	if (align <= 4096) {
		return raw;
	}
	uintptr_t addr = (uintptr_t)raw;
	uintptr_t aligned = (addr + (align - 1)) & ~(uintptr_t)(align - 1);
	if (aligned > addr) {
		munmap(raw, (size_t)(aligned - addr));
	}
	uintptr_t tail = aligned + bytes;
	uintptr_t end = addr + req;
	if (end > tail) {
		munmap((void*)tail, (size_t)(end - tail));
	}
	return (void*)aligned;
}

void lin_pal_free_pages(void* ptr, size_t bytes) {
	if (ptr != NULL && bytes > 0) {
		munmap(ptr, bytes);
	}
}

int64_t lin_pal_write_stdout(const uint8_t* data, size_t len) {
	return (int64_t)write(STDOUT_FILENO, data, len);
}

int64_t lin_pal_write_stderr(const uint8_t* data, size_t len) {
	return (int64_t)write(STDERR_FILENO, data, len);
}

void lin_pal_exit(int32_t code) {
	_exit(code);
}

void lin_pal_abort(void) {
	abort();
}

int64_t lin_pal_monotonic_ns(void) {
	struct timespec ts;
	if (clock_gettime(CLOCK_MONOTONIC, &ts) != 0) {
		return 0;
	}
	return (int64_t)ts.tv_sec * 1000000000LL + (int64_t)ts.tv_nsec;
}

int64_t lin_pal_wall_ns(void) {
	struct timespec ts;
	if (clock_gettime(CLOCK_REALTIME, &ts) != 0) {
		return 0;
	}
	return (int64_t)ts.tv_sec * 1000000000LL + (int64_t)ts.tv_nsec;
}

int32_t lin_pal_random_bytes(uint8_t* dst, size_t len) {
	int fd = open("/dev/urandom", O_RDONLY);
	if (fd < 0) {
		return -1;
	}
	size_t off = 0;
	while (off < len) {
		ssize_t n = read(fd, dst + off, len - off);
		if (n <= 0) {
			close(fd);
			return -1;
		}
		off += (size_t)n;
	}
	close(fd);
	return 0;
}

int32_t lin_pal_stack_bounds(uintptr_t* out_low, uintptr_t* out_high) {
	if (out_low != NULL) {
		*out_low = 0;
	}
	if (out_high != NULL) {
		*out_high = 0;
	}
	return 0;
}

void lin_pal_yield(void) {
	sched_yield();
}

void lin_pal_sleep_ns(int64_t ns) {
	if (ns <= 0) {
		return;
	}
	struct timespec req;
	req.tv_sec = (time_t)(ns / 1000000000LL);
	req.tv_nsec = (long)(ns % 1000000000LL);
	nanosleep(&req, NULL);
}
