/*
 * Reference POSIX implementation of Lin's 10-symbol Tier 0 PAL contract (`lin_pal.h`),
 * plus opt-in Tier 1 Filesystem PAL hooks (`-DLIN_PAL_ENABLE_FS`, 8 additional symbols).
 * Intended as a starting template for custom / new OS porters.
 */
#define _POSIX_C_SOURCE 200809L
#include "lin_pal.h"

#include <fcntl.h>
#include <sched.h>
#include <stdlib.h>
#include <sys/mman.h>
#include <time.h>
#include <unistd.h>

#ifdef LIN_PAL_ENABLE_FS
#include <dirent.h>
#include <errno.h>
#include <string.h>
#include <sys/stat.h>
#endif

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

int64_t lin_pal_write(int32_t stream, const uint8_t* data, size_t len) {
	int fd;
	if (stream == LIN_PAL_STDOUT) {
		fd = STDOUT_FILENO;
	} else if (stream == LIN_PAL_STDERR) {
		fd = STDERR_FILENO;
	} else {
		return LIN_PAL_ERR_INVALID;
	}
	return (int64_t)write(fd, data, len);
}

void lin_pal_exit(int32_t code) {
	_exit(code);
}

void lin_pal_abort(void) {
	abort();
}

int64_t lin_pal_clock_ns(int32_t kind) {
	clockid_t clk;
	if (kind == LIN_PAL_CLOCK_MONOTONIC) {
		clk = CLOCK_MONOTONIC;
	} else if (kind == LIN_PAL_CLOCK_WALL) {
		clk = CLOCK_REALTIME;
	} else {
		return 0;
	}
	struct timespec ts;
	if (clock_gettime(clk, &ts) != 0) {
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

#ifdef LIN_PAL_ENABLE_FS

static int32_t lin_pal_errno_to_err(int err) {
	switch (err) {
	case ENOENT:
		return LIN_PAL_ERR_NOT_FOUND;
	case EACCES:
	case EPERM:
		return LIN_PAL_ERR_PERM;
	case EEXIST:
		return LIN_PAL_ERR_EXISTS;
	case EISDIR:
		return LIN_PAL_ERR_IS_DIR;
	case ENOTDIR:
		return LIN_PAL_ERR_NOT_DIR;
	case ENOTEMPTY:
		return LIN_PAL_ERR_NOT_EMPTY;
	case EINVAL:
	case EBADF:
	case ENAMETOOLONG:
		return LIN_PAL_ERR_INVALID;
	case EINTR:
		return LIN_PAL_ERR_INTR;
	case EPIPE:
		return LIN_PAL_ERR_PIPE;
	case ENOSYS:
#if defined(ENOTSUP) && (ENOTSUP != EOPNOTSUPP)
	case ENOTSUP:
#endif
#ifdef EOPNOTSUPP
	case EOPNOTSUPP:
#endif
		return LIN_PAL_ERR_UNSUPPORTED;
	default:
		return LIN_PAL_ERR_OTHER;
	}
}

static const char* lin_pal_copy_cpath(
	const uint8_t* path,
	size_t path_len,
	char* stack_buf,
	size_t stack_cap,
	char** out_heap
) {
	*out_heap = NULL;
	if (path == NULL || path_len == 0) {
		return NULL;
	}
	if (memchr(path, 0, path_len) != NULL) {
		return NULL;
	}
	if (path_len + 1 <= stack_cap) {
		memcpy(stack_buf, path, path_len);
		stack_buf[path_len] = '\0';
		return stack_buf;
	}
	char* heap = (char*)malloc(path_len + 1);
	if (heap == NULL) {
		return NULL;
	}
	memcpy(heap, path, path_len);
	heap[path_len] = '\0';
	*out_heap = heap;
	return heap;
}

int64_t lin_pal_fs_open(const uint8_t* path, size_t path_len, uint32_t flags) {
	char stack_buf[1024];
	char* heap_path = NULL;
	const char* cpath = lin_pal_copy_cpath(path, path_len, stack_buf, sizeof(stack_buf), &heap_path);
	if (cpath == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	int want_read = (flags & LIN_PAL_FS_READ) != 0;
	int want_write = (flags & LIN_PAL_FS_WRITE) != 0;
	if (!want_read && !want_write) {
		free(heap_path);
		return LIN_PAL_ERR_INVALID;
	}
	int oflags = (want_read && want_write) ? O_RDWR : (want_write ? O_WRONLY : O_RDONLY);
	if ((flags & LIN_PAL_FS_CREATE) != 0) {
		oflags |= O_CREAT;
	}
	if ((flags & LIN_PAL_FS_TRUNC) != 0) {
		oflags |= O_TRUNC;
	}
	if ((flags & LIN_PAL_FS_APPEND) != 0) {
		oflags |= O_APPEND;
	}
	int fd = open(cpath, oflags, 0666);
	int saved = errno;
	free(heap_path);
	if (fd < 0) {
		return (int64_t)lin_pal_errno_to_err(saved);
	}
	return (int64_t)fd;
}

int64_t lin_pal_fs_read(int64_t handle, uint8_t* dst, size_t cap) {
	if (handle < 0 || (cap > 0 && dst == NULL)) {
		return LIN_PAL_ERR_INVALID;
	}
	if (cap == 0) {
		return 0;
	}
	ssize_t n = read((int)handle, dst, cap);
	if (n < 0) {
		return (int64_t)lin_pal_errno_to_err(errno);
	}
	return (int64_t)n;
}

int64_t lin_pal_fs_write(int64_t handle, const uint8_t* src, size_t len) {
	if (handle < 0 || (len > 0 && src == NULL)) {
		return LIN_PAL_ERR_INVALID;
	}
	if (len == 0) {
		return 0;
	}
	ssize_t n = write((int)handle, src, len);
	if (n < 0) {
		return (int64_t)lin_pal_errno_to_err(errno);
	}
	return (int64_t)n;
}

int32_t lin_pal_fs_close(int64_t handle) {
	if (handle < 0) {
		return LIN_PAL_ERR_INVALID;
	}
	if (close((int)handle) != 0) {
		return lin_pal_errno_to_err(errno);
	}
	return 0;
}

int32_t lin_pal_fs_stat(
	const uint8_t* path,
	size_t path_len,
	int32_t follow_links,
	int64_t* out_size,
	int64_t* out_kind
) {
	char stack_buf[1024];
	char* heap_path = NULL;
	const char* cpath = lin_pal_copy_cpath(path, path_len, stack_buf, sizeof(stack_buf), &heap_path);
	if (cpath == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	struct stat st;
	int rc = follow_links != 0 ? stat(cpath, &st) : lstat(cpath, &st);
	int saved = errno;
	free(heap_path);
	if (rc != 0) {
		return lin_pal_errno_to_err(saved);
	}
	int64_t kind = LIN_PAL_FS_KIND_OTHER;
	if (S_ISREG(st.st_mode)) {
		kind = LIN_PAL_FS_KIND_FILE;
	} else if (S_ISDIR(st.st_mode)) {
		kind = LIN_PAL_FS_KIND_DIR;
	} else if (S_ISLNK(st.st_mode)) {
		kind = LIN_PAL_FS_KIND_SYMLINK;
	}
	if (out_size != NULL) {
		*out_size = (int64_t)st.st_size;
	}
	if (out_kind != NULL) {
		*out_kind = kind;
	}
	return 0;
}

int64_t lin_pal_fs_readdir(const uint8_t* path, size_t path_len, uint8_t* buf, size_t buf_cap) {
	char stack_buf[1024];
	char* heap_path = NULL;
	const char* cpath = lin_pal_copy_cpath(path, path_len, stack_buf, sizeof(stack_buf), &heap_path);
	if (cpath == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	DIR* d = opendir(cpath);
	int saved = errno;
	free(heap_path);
	if (d == NULL) {
		return (int64_t)lin_pal_errno_to_err(saved);
	}
	size_t total = 0;
	for (;;) {
		errno = 0;
		struct dirent* ent = readdir(d);
		if (ent == NULL) {
			int rerr = errno;
			closedir(d);
			if (rerr != 0) {
				return (int64_t)lin_pal_errno_to_err(rerr);
			}
			return (int64_t)total;
		}
		const char* nm = ent->d_name;
		if ((nm[0] == '.' && nm[1] == '\0') || (nm[0] == '.' && nm[1] == '.' && nm[2] == '\0')) {
			continue;
		}
		size_t nlen = strlen(nm);
		size_t need = nlen + 1;
		if (buf != NULL && total <= buf_cap && need <= buf_cap - total) {
			memcpy(buf + total, nm, need);
		}
		total += need;
	}
}

int32_t lin_pal_fs_mkdir(const uint8_t* path, size_t path_len) {
	char stack_buf[1024];
	char* heap_path = NULL;
	const char* cpath = lin_pal_copy_cpath(path, path_len, stack_buf, sizeof(stack_buf), &heap_path);
	if (cpath == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	int rc = mkdir(cpath, 0777);
	int saved = errno;
	free(heap_path);
	if (rc != 0) {
		return lin_pal_errno_to_err(saved);
	}
	return 0;
}

int32_t lin_pal_fs_remove(const uint8_t* path, size_t path_len) {
	char stack_buf[1024];
	char* heap_path = NULL;
	const char* cpath = lin_pal_copy_cpath(path, path_len, stack_buf, sizeof(stack_buf), &heap_path);
	if (cpath == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	int rc = unlink(cpath);
	if (rc != 0 && (errno == EISDIR || errno == EPERM)) {
		rc = rmdir(cpath);
	}
	int saved = errno;
	free(heap_path);
	if (rc != 0) {
		return lin_pal_errno_to_err(saved);
	}
	return 0;
}

#endif /* LIN_PAL_ENABLE_FS */
