/*
 * Reference POSIX implementation of Lin's 10-symbol Tier 0 PAL contract (`lin_pal.h`),
 * plus opt-in Tier 1 Filesystem PAL hooks (`-DLIN_PAL_ENABLE_FS`, 11 additional symbols),
 * Tier 1 Process PAL hooks (`-DLIN_PAL_ENABLE_PROCESS`, 9 additional symbols),
 * Tier 1 Threads PAL hooks (`-DLIN_PAL_ENABLE_THREADS`, 7 additional symbols), and
 * Tier 1 Networking PAL hooks (`-DLIN_PAL_ENABLE_NET`, 10 additional symbols) — 47 symbols total.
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

#if defined(LIN_PAL_ENABLE_FS) || defined(LIN_PAL_ENABLE_PROCESS) || defined(LIN_PAL_ENABLE_THREADS) || defined(LIN_PAL_ENABLE_NET)
#include <errno.h>
#include <string.h>
#endif

#ifdef LIN_PAL_ENABLE_FS
#include <dirent.h>
#include <stdio.h>
#include <sys/stat.h>
#endif

#ifdef LIN_PAL_ENABLE_PROCESS
#include <signal.h>
#include <sys/wait.h>
extern char** environ;
#endif

#ifdef LIN_PAL_ENABLE_THREADS
#include <limits.h>
#include <pthread.h>
#endif

#ifdef LIN_PAL_ENABLE_NET
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <sys/socket.h>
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

#if defined(LIN_PAL_ENABLE_FS) || defined(LIN_PAL_ENABLE_PROCESS) || defined(LIN_PAL_ENABLE_THREADS) || defined(LIN_PAL_ENABLE_NET)

static int32_t lin_pal_errno_to_err(int err) {
	switch (err) {
	case ENOENT:
	case ESRCH:
	case ECHILD:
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
	case ETIMEDOUT:
		return LIN_PAL_ERR_TIMED_OUT;
	case EAGAIN:
#if defined(EWOULDBLOCK) && (EWOULDBLOCK != EAGAIN)
	case EWOULDBLOCK:
#endif
		return LIN_PAL_ERR_WOULD_BLOCK;
	case ECONNRESET:
#ifdef ECONNABORTED
	case ECONNABORTED:
#endif
		return LIN_PAL_ERR_CONN_RESET;
	case ECONNREFUSED:
		return LIN_PAL_ERR_CONN_REFUSED;
	case EADDRINUSE:
		return LIN_PAL_ERR_ADDR_IN_USE;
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

#endif /* LIN_PAL_ENABLE_FS || LIN_PAL_ENABLE_PROCESS || LIN_PAL_ENABLE_THREADS || LIN_PAL_ENABLE_NET */

#if defined(LIN_PAL_ENABLE_PROCESS) || defined(LIN_PAL_ENABLE_NET)

static int lin_pal_set_cloexec(int fd) {
	int flags = fcntl(fd, F_GETFD);
	if (flags < 0) {
		return -1;
	}
	return fcntl(fd, F_SETFD, flags | FD_CLOEXEC);
}

#endif /* LIN_PAL_ENABLE_PROCESS || LIN_PAL_ENABLE_NET */

#if defined(LIN_PAL_ENABLE_FS) || defined(LIN_PAL_ENABLE_PROCESS)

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

#endif /* LIN_PAL_ENABLE_FS || LIN_PAL_ENABLE_PROCESS */

#ifdef LIN_PAL_ENABLE_FS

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

int32_t lin_pal_fs_rename(const uint8_t* from, size_t from_len, const uint8_t* to, size_t to_len) {
	char from_stack[1024];
	char to_stack[1024];
	char* from_heap = NULL;
	char* to_heap = NULL;
	const char* cfrom = lin_pal_copy_cpath(from, from_len, from_stack, sizeof(from_stack), &from_heap);
	const char* cto = lin_pal_copy_cpath(to, to_len, to_stack, sizeof(to_stack), &to_heap);
	if (cfrom == NULL || cto == NULL) {
		free(from_heap);
		free(to_heap);
		return LIN_PAL_ERR_INVALID;
	}
	int rc = rename(cfrom, cto);
	int saved = errno;
	free(from_heap);
	free(to_heap);
	if (rc != 0) {
		return lin_pal_errno_to_err(saved);
	}
	return 0;
}

int64_t lin_pal_fs_seek(int64_t handle, int64_t offset, int32_t whence) {
	if (handle < 0) {
		return LIN_PAL_ERR_INVALID;
	}
	int posix_whence;
	if (whence == LIN_PAL_SEEK_SET) {
		posix_whence = SEEK_SET;
	} else if (whence == LIN_PAL_SEEK_CUR) {
		posix_whence = SEEK_CUR;
	} else if (whence == LIN_PAL_SEEK_END) {
		posix_whence = SEEK_END;
	} else {
		return LIN_PAL_ERR_INVALID;
	}
	off_t pos = lseek((int)handle, (off_t)offset, posix_whence);
	if (pos == (off_t)-1) {
		return (int64_t)lin_pal_errno_to_err(errno);
	}
	return (int64_t)pos;
}

int32_t lin_pal_fs_sync(int64_t handle) {
	if (handle < 0) {
		return LIN_PAL_ERR_INVALID;
	}
	for (;;) {
		if (fsync((int)handle) == 0) {
			return 0;
		}
		if (errno == EINTR) {
			continue;
		}
		return lin_pal_errno_to_err(errno);
	}
}

#endif /* LIN_PAL_ENABLE_FS */

#ifdef LIN_PAL_ENABLE_PROCESS

static int g_lin_pal_posix_argc = 0;
static char** g_lin_pal_posix_argv = NULL;

/* Optional POSIX host entry helper; if not called, Linux falls back to `/proc/self/cmdline`. */
void lin_pal_posix_set_args(int argc, char** argv) {
	g_lin_pal_posix_argc = argc > 0 ? argc : 0;
	g_lin_pal_posix_argv = argv;
}

int64_t lin_pal_proc_args(uint8_t* buf, size_t cap) {
	if (g_lin_pal_posix_argv != NULL && g_lin_pal_posix_argc > 0) {
		size_t total = 0;
		for (int i = 0; i < g_lin_pal_posix_argc; i++) {
			const char* arg = g_lin_pal_posix_argv[i] != NULL ? g_lin_pal_posix_argv[i] : "";
			size_t need = strlen(arg) + 1;
			if (buf != NULL && total <= cap && need <= cap - total) {
				memcpy(buf + total, arg, need);
			}
			total += need;
		}
		return (int64_t)total;
	}
	int fd = open("/proc/self/cmdline", O_RDONLY);
	if (fd < 0) {
		return 0;
	}
	size_t total = 0;
	uint8_t chunk[1024];
	for (;;) {
		ssize_t n = read(fd, chunk, sizeof(chunk));
		if (n < 0) {
			if (errno == EINTR) {
				continue;
			}
			int saved = errno;
			close(fd);
			return (int64_t)lin_pal_errno_to_err(saved);
		}
		if (n == 0) {
			break;
		}
		size_t un = (size_t)n;
		if (buf != NULL && total < cap) {
			size_t copy_n = un <= (cap - total) ? un : (cap - total);
			memcpy(buf + total, chunk, copy_n);
		}
		total += un;
	}
	close(fd);
	return (int64_t)total;
}

int64_t lin_pal_proc_env(const uint8_t* key, size_t key_len, uint8_t* dst, size_t cap) {
	if (key != NULL) {
		if (key_len == 0 || memchr(key, 0, key_len) != NULL || memchr(key, '=', key_len) != NULL) {
			return LIN_PAL_ERR_INVALID;
		}
		if (environ == NULL) {
			return LIN_PAL_ERR_NOT_FOUND;
		}
		for (char** ep = environ; *ep != NULL; ep++) {
			const char* entry = *ep;
			if (strncmp(entry, (const char*)key, key_len) == 0 && entry[key_len] == '=') {
				const char* val = entry + key_len + 1;
				size_t vlen = strlen(val);
				if (dst != NULL && vlen <= cap && vlen > 0) {
					memcpy(dst, val, vlen);
				}
				return (int64_t)vlen;
			}
		}
		return LIN_PAL_ERR_NOT_FOUND;
	}
	if (environ == NULL) {
		return 0;
	}
	size_t total = 0;
	for (char** ep = environ; *ep != NULL; ep++) {
		size_t need = strlen(*ep) + 1;
		if (dst != NULL && total <= cap && need <= cap - total) {
			memcpy(dst + total, *ep, need);
		}
		total += need;
	}
	return (int64_t)total;
}

int64_t lin_pal_proc_getcwd(uint8_t* dst, size_t cap) {
	char stack_buf[4096];
	char* cur = stack_buf;
	size_t cur_cap = sizeof(stack_buf);
	char* heap = NULL;
	for (;;) {
		if (getcwd(cur, cur_cap) != NULL) {
			size_t len = strlen(cur);
			if (dst != NULL && len <= cap && len > 0) {
				memcpy(dst, cur, len);
			}
			free(heap);
			return (int64_t)len;
		}
		int saved = errno;
		if (saved != ERANGE || cur_cap >= 1048576) {
			free(heap);
			return (int64_t)lin_pal_errno_to_err(saved);
		}
		cur_cap *= 2;
		char* next = (char*)realloc(heap, cur_cap);
		if (next == NULL) {
			free(heap);
			return LIN_PAL_ERR_OTHER;
		}
		heap = next;
		cur = heap;
	}
}

int32_t lin_pal_proc_chdir(const uint8_t* path, size_t path_len) {
	char stack_buf[1024];
	char* heap_path = NULL;
	const char* cpath = lin_pal_copy_cpath(path, path_len, stack_buf, sizeof(stack_buf), &heap_path);
	if (cpath == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	int rc = chdir(cpath);
	int saved = errno;
	free(heap_path);
	if (rc != 0) {
		return lin_pal_errno_to_err(saved);
	}
	return 0;
}

int32_t lin_pal_proc_setenv(const uint8_t* key, size_t key_len, const uint8_t* val, size_t val_len) {
	if (key == NULL || key_len == 0 || memchr(key, 0, key_len) != NULL || memchr(key, '=', key_len) != NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	char key_stack[256];
	char* key_heap = NULL;
	const char* ckey = lin_pal_copy_cpath(key, key_len, key_stack, sizeof(key_stack), &key_heap);
	if (ckey == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	if (val == NULL) {
		int rc = unsetenv(ckey);
		int saved = errno;
		free(key_heap);
		if (rc != 0) {
			return lin_pal_errno_to_err(saved);
		}
		return 0;
	}
	if (val_len > 0 && memchr(val, 0, val_len) != NULL) {
		free(key_heap);
		return LIN_PAL_ERR_INVALID;
	}
	char val_stack[1024];
	char* val_heap = NULL;
	const char* cval = "";
	if (val_len > 0) {
		if (val_len + 1 <= sizeof(val_stack)) {
			memcpy(val_stack, val, val_len);
			val_stack[val_len] = '\0';
			cval = val_stack;
		} else {
			val_heap = (char*)malloc(val_len + 1);
			if (val_heap == NULL) {
				free(key_heap);
				return LIN_PAL_ERR_OTHER;
			}
			memcpy(val_heap, val, val_len);
			val_heap[val_len] = '\0';
			cval = val_heap;
		}
	}
	int rc = setenv(ckey, cval, 1);
	int saved = errno;
	free(key_heap);
	free(val_heap);
	if (rc != 0) {
		return lin_pal_errno_to_err(saved);
	}
	return 0;
}

int64_t lin_pal_proc_read_stdin(uint8_t* dst, size_t cap) {
	if (cap > 0 && dst == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	if (cap == 0) {
		return 0;
	}
	for (;;) {
		ssize_t n = read(STDIN_FILENO, dst, cap);
		if (n < 0) {
			if (errno == EINTR) {
				continue;
			}
			return (int64_t)lin_pal_errno_to_err(errno);
		}
		return (int64_t)n;
	}
}

static void lin_pal_close_if_open(int* fd) {
	if (*fd >= 0) {
		close(*fd);
		*fd = -1;
	}
}

int64_t lin_pal_proc_spawn(
	const uint8_t* nul_argv,
	size_t argv_bytes,
	const uint8_t* cwd,
	size_t cwd_len,
	const uint8_t* nul_env,
	size_t env_bytes,
	uint32_t stdio_flags,
	int64_t* out_pipes3
) {
	if (out_pipes3 != NULL) {
		out_pipes3[0] = -1;
		out_pipes3[1] = -1;
		out_pipes3[2] = -1;
	}
	if (nul_argv == NULL || argv_bytes == 0 || nul_argv[argv_bytes - 1] != 0) {
		return LIN_PAL_ERR_INVALID;
	}
	if (nul_env == NULL && env_bytes != 0) {
		return LIN_PAL_ERR_INVALID;
	}
	uint32_t in_mode = (stdio_flags >> LIN_PAL_STDIO_STDIN_SHIFT) & LIN_PAL_STDIO_MASK;
	uint32_t out_mode = (stdio_flags >> LIN_PAL_STDIO_STDOUT_SHIFT) & LIN_PAL_STDIO_MASK;
	uint32_t err_mode = (stdio_flags >> LIN_PAL_STDIO_STDERR_SHIFT) & LIN_PAL_STDIO_MASK;
	if (in_mode > LIN_PAL_STDIO_NULL || out_mode > LIN_PAL_STDIO_NULL || err_mode > LIN_PAL_STDIO_NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	if ((in_mode == LIN_PAL_STDIO_PIPED || out_mode == LIN_PAL_STDIO_PIPED || err_mode == LIN_PAL_STDIO_PIPED) &&
		out_pipes3 == NULL) {
		return LIN_PAL_ERR_INVALID;
	}

	/* Parse optional NUL-delimited child environment (`KEY=VAL\0...`) before fork for async-signal safety. */
	char* env_copy = NULL;
	char** env_ptrs = NULL;
	if (nul_env != NULL) {
		size_t envc = 0;
		if (env_bytes > 0) {
			if (nul_env[env_bytes - 1] != 0) {
				return LIN_PAL_ERR_INVALID;
			}
			size_t ep = 0;
			while (ep < env_bytes) {
				size_t start = ep;
				const uint8_t* eq = NULL;
				while (ep < env_bytes && nul_env[ep] != 0) {
					if (eq == NULL && nul_env[ep] == (uint8_t)'=') {
						eq = nul_env + ep;
					}
					ep++;
				}
				if (eq == NULL || eq == nul_env + start) {
					return LIN_PAL_ERR_INVALID;
				}
				envc++;
				ep++;
			}
			env_copy = (char*)malloc(env_bytes);
			if (env_copy == NULL) {
				return LIN_PAL_ERR_OTHER;
			}
			memcpy(env_copy, nul_env, env_bytes);
		}
		env_ptrs = (char**)malloc((envc + 1) * sizeof(char*));
		if (env_ptrs == NULL) {
			free(env_copy);
			return LIN_PAL_ERR_OTHER;
		}
		size_t eidx = 0;
		size_t epos = 0;
		while (epos < env_bytes && eidx < envc) {
			env_ptrs[eidx++] = env_copy + epos;
			while (epos < env_bytes && env_copy[epos] != '\0') {
				epos++;
			}
			epos++;
		}
		env_ptrs[eidx] = NULL;
	}

	/* Parse concatenated NUL-delimited argv buffer into a mutable copy + argv pointer array. */
	size_t argc = 0;
	for (size_t i = 0; i < argv_bytes; i++) {
		if (nul_argv[i] == 0) {
			argc++;
		}
	}
	if (argc == 0 || nul_argv[0] == 0) {
		free(env_copy);
		free(env_ptrs);
		return LIN_PAL_ERR_INVALID;
	}
	char* argv_copy = (char*)malloc(argv_bytes);
	char** argv_ptrs = (char**)malloc((argc + 1) * sizeof(char*));
	if (argv_copy == NULL || argv_ptrs == NULL) {
		free(env_copy);
		free(env_ptrs);
		free(argv_copy);
		free(argv_ptrs);
		return LIN_PAL_ERR_OTHER;
	}
	memcpy(argv_copy, nul_argv, argv_bytes);
	size_t idx = 0;
	size_t pos = 0;
	while (pos < argv_bytes && idx < argc) {
		argv_ptrs[idx++] = argv_copy + pos;
		while (pos < argv_bytes && argv_copy[pos] != '\0') {
			pos++;
		}
		pos++;
	}
	argv_ptrs[idx] = NULL;

	char cwd_stack[1024];
	char* cwd_heap = NULL;
	const char* ccwd = NULL;
	if (cwd != NULL && cwd_len > 0) {
		ccwd = lin_pal_copy_cpath(cwd, cwd_len, cwd_stack, sizeof(cwd_stack), &cwd_heap);
		if (ccwd == NULL) {
			free(env_copy);
			free(env_ptrs);
			free(argv_copy);
			free(argv_ptrs);
			return LIN_PAL_ERR_INVALID;
		}
	}

	int in_p[2] = {-1, -1};
	int out_p[2] = {-1, -1};
	int err_p[2] = {-1, -1};
	int exec_err_p[2] = {-1, -1};
	int setup_err = 0;

	if (pipe(exec_err_p) != 0 || lin_pal_set_cloexec(exec_err_p[0]) != 0 || lin_pal_set_cloexec(exec_err_p[1]) != 0) {
		setup_err = errno;
	}
	if (setup_err == 0 && in_mode == LIN_PAL_STDIO_PIPED &&
		(pipe(in_p) != 0 || lin_pal_set_cloexec(in_p[0]) != 0 || lin_pal_set_cloexec(in_p[1]) != 0)) {
		setup_err = errno;
	}
	if (setup_err == 0 && out_mode == LIN_PAL_STDIO_PIPED &&
		(pipe(out_p) != 0 || lin_pal_set_cloexec(out_p[0]) != 0 || lin_pal_set_cloexec(out_p[1]) != 0)) {
		setup_err = errno;
	}
	if (setup_err == 0 && err_mode == LIN_PAL_STDIO_PIPED &&
		(pipe(err_p) != 0 || lin_pal_set_cloexec(err_p[0]) != 0 || lin_pal_set_cloexec(err_p[1]) != 0)) {
		setup_err = errno;
	}
	if (setup_err != 0) {
		lin_pal_close_if_open(&in_p[0]);
		lin_pal_close_if_open(&in_p[1]);
		lin_pal_close_if_open(&out_p[0]);
		lin_pal_close_if_open(&out_p[1]);
		lin_pal_close_if_open(&err_p[0]);
		lin_pal_close_if_open(&err_p[1]);
		lin_pal_close_if_open(&exec_err_p[0]);
		lin_pal_close_if_open(&exec_err_p[1]);
		free(cwd_heap);
		free(env_copy);
		free(env_ptrs);
		free(argv_copy);
		free(argv_ptrs);
		return (int64_t)lin_pal_errno_to_err(setup_err);
	}

	pid_t pid = fork();
	if (pid < 0) {
		int saved = errno;
		lin_pal_close_if_open(&in_p[0]);
		lin_pal_close_if_open(&in_p[1]);
		lin_pal_close_if_open(&out_p[0]);
		lin_pal_close_if_open(&out_p[1]);
		lin_pal_close_if_open(&err_p[0]);
		lin_pal_close_if_open(&err_p[1]);
		lin_pal_close_if_open(&exec_err_p[0]);
		lin_pal_close_if_open(&exec_err_p[1]);
		free(cwd_heap);
		free(env_copy);
		free(env_ptrs);
		free(argv_copy);
		free(argv_ptrs);
		return (int64_t)lin_pal_errno_to_err(saved);
	}

	if (pid == 0) {
		close(exec_err_p[0]);
		if (in_mode == LIN_PAL_STDIO_PIPED) {
			close(in_p[1]);
			if (dup2(in_p[0], STDIN_FILENO) < 0) {
				int e = errno;
				ssize_t _w = write(exec_err_p[1], &e, sizeof(e));
				(void)_w;
				_exit(127);
			}
			if (in_p[0] != STDIN_FILENO) {
				close(in_p[0]);
			}
		} else if (in_mode == LIN_PAL_STDIO_NULL) {
			int nfd = open("/dev/null", O_RDONLY);
			if (nfd >= 0) {
				dup2(nfd, STDIN_FILENO);
				if (nfd != STDIN_FILENO) {
					close(nfd);
				}
			}
		}
		if (out_mode == LIN_PAL_STDIO_PIPED) {
			close(out_p[0]);
			if (dup2(out_p[1], STDOUT_FILENO) < 0) {
				int e = errno;
				ssize_t _w = write(exec_err_p[1], &e, sizeof(e));
				(void)_w;
				_exit(127);
			}
			if (out_p[1] != STDOUT_FILENO) {
				close(out_p[1]);
			}
		} else if (out_mode == LIN_PAL_STDIO_NULL) {
			int nfd = open("/dev/null", O_WRONLY);
			if (nfd >= 0) {
				dup2(nfd, STDOUT_FILENO);
				if (nfd != STDOUT_FILENO) {
					close(nfd);
				}
			}
		}
		if (err_mode == LIN_PAL_STDIO_PIPED) {
			close(err_p[0]);
			if (dup2(err_p[1], STDERR_FILENO) < 0) {
				int e = errno;
				ssize_t _w = write(exec_err_p[1], &e, sizeof(e));
				(void)_w;
				_exit(127);
			}
			if (err_p[1] != STDERR_FILENO) {
				close(err_p[1]);
			}
		} else if (err_mode == LIN_PAL_STDIO_NULL) {
			int nfd = open("/dev/null", O_WRONLY);
			if (nfd >= 0) {
				dup2(nfd, STDERR_FILENO);
				if (nfd != STDERR_FILENO) {
					close(nfd);
				}
			}
		}
		if (ccwd != NULL && chdir(ccwd) != 0) {
			int e = errno;
			ssize_t _w = write(exec_err_p[1], &e, sizeof(e));
			(void)_w;
			_exit(127);
		}
		if (env_ptrs != NULL) {
			environ = env_ptrs;
		}
		execvp(argv_ptrs[0], argv_ptrs);
		int e = errno;
		ssize_t _w = write(exec_err_p[1], &e, sizeof(e));
		(void)_w;
		_exit(127);
	}

	/* Parent: close child pipe ends and wait on CLOEXEC exec-error pipe. */
	close(exec_err_p[1]);
	lin_pal_close_if_open(&in_p[0]);
	lin_pal_close_if_open(&out_p[1]);
	lin_pal_close_if_open(&err_p[1]);
	free(cwd_heap);
	free(env_copy);
	free(env_ptrs);
	free(argv_copy);
	free(argv_ptrs);

	int child_err = 0;
	ssize_t nread = 0;
	for (;;) {
		nread = read(exec_err_p[0], &child_err, sizeof(child_err));
		if (nread < 0 && errno == EINTR) {
			continue;
		}
		break;
	}
	close(exec_err_p[0]);

	if (nread == (ssize_t)sizeof(child_err)) {
		int st = 0;
		while (waitpid(pid, &st, 0) < 0 && errno == EINTR) {}
		lin_pal_close_if_open(&in_p[1]);
		lin_pal_close_if_open(&out_p[0]);
		lin_pal_close_if_open(&err_p[0]);
		return (int64_t)lin_pal_errno_to_err(child_err);
	}

	if (out_pipes3 != NULL) {
		out_pipes3[0] = (int64_t)in_p[1];
		out_pipes3[1] = (int64_t)out_p[0];
		out_pipes3[2] = (int64_t)err_p[0];
	}
	return (int64_t)pid;
}

int32_t lin_pal_proc_wait(int64_t handle, int32_t nonblock, int32_t* out_exit_code) {
	if (handle <= 0) {
		return LIN_PAL_ERR_INVALID;
	}
	int options = nonblock != 0 ? WNOHANG : 0;
	int st = 0;
	for (;;) {
		pid_t r = waitpid((pid_t)handle, &st, options);
		if (r < 0) {
			if (errno == EINTR && nonblock == 0) {
				continue;
			}
			return lin_pal_errno_to_err(errno);
		}
		if (r == 0) {
			return LIN_PAL_ERR_WOULD_BLOCK;
		}
		if (out_exit_code != NULL) {
			if (WIFEXITED(st)) {
				*out_exit_code = (int32_t)WEXITSTATUS(st);
			} else if (WIFSIGNALED(st)) {
				*out_exit_code = (int32_t)(128 + WTERMSIG(st));
			} else {
				*out_exit_code = 1;
			}
		}
		return 0;
	}
}

int32_t lin_pal_proc_kill(int64_t handle) {
	if (handle <= 0) {
		return LIN_PAL_ERR_INVALID;
	}
	if (kill((pid_t)handle, SIGKILL) != 0) {
		return lin_pal_errno_to_err(errno);
	}
	return 0;
}

#endif /* LIN_PAL_ENABLE_PROCESS */

#ifdef LIN_PAL_ENABLE_THREADS

/* --- Tier 1 Threads PAL POSIX Reference Implementation (7 symbols) --- */

#define LIN_PAL_TLS_MAX_SLOTS 64u
#define LIN_PAL_FUTEX_BUCKETS 64u

typedef struct lin_pal_thread_rec {
	int64_t id;
	pthread_t pt;
	struct lin_pal_thread_rec* next;
} lin_pal_thread_rec;

typedef struct lin_pal_thread_start {
	void (*entry)(void*);
	void* arg;
} lin_pal_thread_start;

static pthread_mutex_t g_lin_pal_thread_mu = PTHREAD_MUTEX_INITIALIZER;
static lin_pal_thread_rec* g_lin_pal_thread_head = NULL;
static int64_t g_lin_pal_next_thread_id = 1;

static void* lin_pal_thread_trampoline(void* raw) {
	lin_pal_thread_start st = *(lin_pal_thread_start*)raw;
	free(raw);
	st.entry(st.arg);
	return NULL;
}

int64_t lin_pal_thread_spawn(void (*entry)(void*), void* arg, size_t stack_bytes) {
	if (entry == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	lin_pal_thread_start* st = (lin_pal_thread_start*)malloc(sizeof(lin_pal_thread_start));
	lin_pal_thread_rec* rec = (lin_pal_thread_rec*)malloc(sizeof(lin_pal_thread_rec));
	if (st == NULL || rec == NULL) {
		free(st);
		free(rec);
		return LIN_PAL_ERR_OTHER;
	}
	st->entry = entry;
	st->arg = arg;

	pthread_attr_t attr;
	int use_attr = 0;
	if (stack_bytes > 0) {
		if (pthread_attr_init(&attr) != 0) {
			free(st);
			free(rec);
			return LIN_PAL_ERR_OTHER;
		}
		size_t sz = stack_bytes;
		size_t min_sz = 65536u;
#ifdef PTHREAD_STACK_MIN
		if ((size_t)PTHREAD_STACK_MIN > min_sz) {
			min_sz = (size_t)PTHREAD_STACK_MIN;
		}
#endif
		if (sz < min_sz) {
			sz = min_sz;
		}
		(void)pthread_attr_setstacksize(&attr, sz);
		use_attr = 1;
	}

	pthread_t pt;
	int rc = pthread_create(&pt, use_attr ? &attr : NULL, lin_pal_thread_trampoline, st);
	if (use_attr) {
		(void)pthread_attr_destroy(&attr);
	}
	if (rc != 0) {
		free(st);
		free(rec);
		return (int64_t)lin_pal_errno_to_err(rc);
	}

	pthread_mutex_lock(&g_lin_pal_thread_mu);
	int64_t id = g_lin_pal_next_thread_id++;
	if (g_lin_pal_next_thread_id <= 0) {
		g_lin_pal_next_thread_id = 1;
	}
	rec->id = id;
	rec->pt = pt;
	rec->next = g_lin_pal_thread_head;
	g_lin_pal_thread_head = rec;
	pthread_mutex_unlock(&g_lin_pal_thread_mu);
	return id;
}

int32_t lin_pal_thread_join(int64_t handle) {
	if (handle <= 0) {
		return LIN_PAL_ERR_INVALID;
	}
	pthread_mutex_lock(&g_lin_pal_thread_mu);
	lin_pal_thread_rec** pp = &g_lin_pal_thread_head;
	lin_pal_thread_rec* found = NULL;
	while (*pp != NULL) {
		if ((*pp)->id == handle) {
			found = *pp;
			*pp = found->next;
			break;
		}
		pp = &(*pp)->next;
	}
	pthread_mutex_unlock(&g_lin_pal_thread_mu);
	if (found == NULL) {
		return LIN_PAL_ERR_NOT_FOUND;
	}
	pthread_t pt = found->pt;
	free(found);
	int rc = pthread_join(pt, NULL);
	if (rc != 0) {
		return lin_pal_errno_to_err(rc);
	}
	return 0;
}

int32_t lin_pal_cpu_count(void) {
	long n = sysconf(_SC_NPROCESSORS_ONLN);
	if (n <= 0) {
		return 1;
	}
	if (n > 1024) {
		return 1024;
	}
	return (int32_t)n;
}

typedef struct lin_pal_futex_waiter {
	const int64_t* addr;
	pthread_cond_t cond;
	int woken;
	int linked;
	struct lin_pal_futex_waiter* next;
} lin_pal_futex_waiter;

typedef struct lin_pal_futex_bucket {
	pthread_mutex_t mu;
	lin_pal_futex_waiter* head;
} lin_pal_futex_bucket;

static pthread_once_t g_lin_pal_futex_once = PTHREAD_ONCE_INIT;
static lin_pal_futex_bucket g_lin_pal_futex_buckets[LIN_PAL_FUTEX_BUCKETS];

static void lin_pal_futex_init_buckets(void) {
	for (size_t i = 0; i < LIN_PAL_FUTEX_BUCKETS; i++) {
		pthread_mutex_init(&g_lin_pal_futex_buckets[i].mu, NULL);
		g_lin_pal_futex_buckets[i].head = NULL;
	}
}

static lin_pal_futex_bucket* lin_pal_futex_bucket_for(const int64_t* addr) {
	pthread_once(&g_lin_pal_futex_once, lin_pal_futex_init_buckets);
	uintptr_t v = (uintptr_t)addr;
	size_t idx = (size_t)((v >> 3) ^ (v >> 11)) & (LIN_PAL_FUTEX_BUCKETS - 1u);
	return &g_lin_pal_futex_buckets[idx];
}

int32_t lin_pal_futex_wait(const int64_t* addr, int64_t expected, int64_t timeout_ns) {
	if (addr == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	lin_pal_futex_bucket* b = lin_pal_futex_bucket_for(addr);
	pthread_mutex_lock(&b->mu);
	int64_t cur = __atomic_load_n(addr, __ATOMIC_SEQ_CST);
	if (cur != expected) {
		pthread_mutex_unlock(&b->mu);
		return 0;
	}
	if (timeout_ns == 0) {
		pthread_mutex_unlock(&b->mu);
		return LIN_PAL_ERR_TIMED_OUT;
	}

	lin_pal_futex_waiter w;
	w.addr = addr;
	w.woken = 0;
	w.linked = 1;
	w.next = b->head;
	if (pthread_cond_init(&w.cond, NULL) != 0) {
		pthread_mutex_unlock(&b->mu);
		return LIN_PAL_ERR_OTHER;
	}
	b->head = &w;

	int32_t ret = 0;
	if (timeout_ns < 0) {
		while (!w.woken) {
			(void)pthread_cond_wait(&w.cond, &b->mu);
		}
	} else {
		struct timespec ts;
		if (clock_gettime(CLOCK_REALTIME, &ts) != 0) {
			ret = LIN_PAL_ERR_OTHER;
		} else {
			int64_t add_sec = timeout_ns / 1000000000LL;
			int64_t add_nsec = timeout_ns % 1000000000LL;
			if (add_sec > 31536000LL) {
				add_sec = 31536000LL;
				add_nsec = 0;
			}
			ts.tv_sec += (time_t)add_sec;
			ts.tv_nsec += (long)add_nsec;
			if (ts.tv_nsec >= 1000000000L) {
				ts.tv_sec += 1;
				ts.tv_nsec -= 1000000000L;
			}
			while (!w.woken) {
				int rc = pthread_cond_timedwait(&w.cond, &b->mu, &ts);
				if (rc == ETIMEDOUT) {
					ret = LIN_PAL_ERR_TIMED_OUT;
					break;
				}
				if (rc != 0 && rc != EINTR) {
					ret = lin_pal_errno_to_err(rc);
					break;
				}
			}
		}
	}

	if (w.linked) {
		lin_pal_futex_waiter** pp = &b->head;
		while (*pp != NULL) {
			if (*pp == &w) {
				*pp = w.next;
				break;
			}
			pp = &(*pp)->next;
		}
		w.linked = 0;
	}
	if (w.woken) {
		ret = 0;
	}
	pthread_mutex_unlock(&b->mu);
	(void)pthread_cond_destroy(&w.cond);
	return ret;
}

int32_t lin_pal_futex_wake(const int64_t* addr, int32_t count) {
	if (addr == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	lin_pal_futex_bucket* b = lin_pal_futex_bucket_for(addr);
	int32_t woken = 0;
	pthread_mutex_lock(&b->mu);
	lin_pal_futex_waiter** pp = &b->head;
	while (*pp != NULL) {
		lin_pal_futex_waiter* w = *pp;
		if (w->addr == addr) {
			*pp = w->next;
			w->next = NULL;
			w->linked = 0;
			w->woken = 1;
			(void)pthread_cond_signal(&w->cond);
			woken++;
			if (count > 0 && woken >= count) {
				break;
			}
		} else {
			pp = &w->next;
		}
	}
	pthread_mutex_unlock(&b->mu);
	return woken;
}

static pthread_once_t g_lin_pal_tls_once = PTHREAD_ONCE_INIT;
static pthread_key_t g_lin_pal_tls_key;

static void lin_pal_tls_dtor(void* p) {
	free(p);
}

static void lin_pal_tls_init_key(void) {
	(void)pthread_key_create(&g_lin_pal_tls_key, lin_pal_tls_dtor);
}

void* lin_pal_tls_get(uint32_t slot) {
	if (slot >= LIN_PAL_TLS_MAX_SLOTS) {
		return NULL;
	}
	pthread_once(&g_lin_pal_tls_once, lin_pal_tls_init_key);
	void** slots = (void**)pthread_getspecific(g_lin_pal_tls_key);
	if (slots == NULL) {
		return NULL;
	}
	return slots[slot];
}

void lin_pal_tls_set(uint32_t slot, void* val) {
	if (slot >= LIN_PAL_TLS_MAX_SLOTS) {
		return;
	}
	pthread_once(&g_lin_pal_tls_once, lin_pal_tls_init_key);
	void** slots = (void**)pthread_getspecific(g_lin_pal_tls_key);
	if (slots == NULL) {
		if (val == NULL) {
			return;
		}
		slots = (void**)calloc(LIN_PAL_TLS_MAX_SLOTS, sizeof(void*));
		if (slots == NULL) {
			return;
		}
		(void)pthread_setspecific(g_lin_pal_tls_key, slots);
	}
	slots[slot] = val;
}

#endif /* LIN_PAL_ENABLE_THREADS */

#ifdef LIN_PAL_ENABLE_NET

/* --- Tier 1 Networking PAL POSIX Reference Implementation (10 symbols) --- */

static int lin_pal_set_nonblock(int fd) {
	int flags = fcntl(fd, F_GETFL);
	if (flags < 0) {
		return -1;
	}
	return fcntl(fd, F_SETFL, flags | O_NONBLOCK);
}

static int lin_pal_net_send_flags(void) {
#ifdef MSG_NOSIGNAL
	return MSG_NOSIGNAL;
#else
	return 0;
#endif
}

static int lin_pal_addr_to_sockaddr(const lin_pal_addr* addr, struct sockaddr_storage* out, socklen_t* out_len) {
	if (addr == NULL || out == NULL || out_len == NULL) {
		return -1;
	}
	memset(out, 0, sizeof(*out));
	if (addr->family == LIN_PAL_AF_INET) {
		struct sockaddr_in sin;
		memset(&sin, 0, sizeof(sin));
		sin.sin_family = AF_INET;
		sin.sin_port = addr->port_be;
		memcpy(&sin.sin_addr, addr->ip, 4);
		memcpy(out, &sin, sizeof(sin));
		*out_len = (socklen_t)sizeof(sin);
		return 0;
	}
	if (addr->family == LIN_PAL_AF_INET6) {
		struct sockaddr_in6 sin6;
		memset(&sin6, 0, sizeof(sin6));
		sin6.sin6_family = AF_INET6;
		sin6.sin6_port = addr->port_be;
		memcpy(&sin6.sin6_addr, addr->ip, 16);
		memcpy(out, &sin6, sizeof(sin6));
		*out_len = (socklen_t)sizeof(sin6);
		return 0;
	}
	return -1;
}

static int lin_pal_sockaddr_to_addr(const struct sockaddr_storage* sa, socklen_t sa_len, lin_pal_addr* out) {
	if (sa == NULL || out == NULL) {
		return -1;
	}
	memset(out, 0, sizeof(*out));
	if (sa->ss_family == AF_INET && sa_len >= (socklen_t)sizeof(struct sockaddr_in)) {
		struct sockaddr_in sin;
		memcpy(&sin, sa, sizeof(sin));
		out->family = LIN_PAL_AF_INET;
		out->port_be = sin.sin_port;
		memcpy(out->ip, &sin.sin_addr, 4);
		return 0;
	}
	if (sa->ss_family == AF_INET6 && sa_len >= (socklen_t)sizeof(struct sockaddr_in6)) {
		struct sockaddr_in6 sin6;
		memcpy(&sin6, sa, sizeof(sin6));
		out->family = LIN_PAL_AF_INET6;
		out->port_be = sin6.sin6_port;
		memcpy(out->ip, &sin6.sin6_addr, 16);
		return 0;
	}
	return -1;
}

static int lin_pal_ns_to_poll_ms(int64_t timeout_ns) {
	if (timeout_ns < 0) {
		return -1;
	}
	if (timeout_ns == 0) {
		return 0;
	}
	int64_t ms = (timeout_ns + 999999LL) / 1000000LL;
	if (ms > 2147483647LL) {
		ms = 2147483647LL;
	}
	return (int)ms;
}

/* Wait on `fd` for `ev` until ready or deadline expires (`timeout_ns == 0`: infinite, `> 0`: ns). */
static int32_t lin_pal_net_wait_fd(int fd, short ev, int64_t timeout_ns, int64_t deadline_ns) {
	for (;;) {
		int ms = -1;
		if (timeout_ns > 0) {
			int64_t rem = deadline_ns - lin_pal_clock_ns(LIN_PAL_CLOCK_MONOTONIC);
			if (rem <= 0) {
				return LIN_PAL_ERR_TIMED_OUT;
			}
			ms = lin_pal_ns_to_poll_ms(rem);
		}
		struct pollfd pfd;
		pfd.fd = fd;
		pfd.events = ev;
		pfd.revents = 0;
		int rc = poll(&pfd, 1, ms);
		if (rc < 0) {
			if (errno == EINTR) {
				continue;
			}
			return lin_pal_errno_to_err(errno);
		}
		if (rc == 0) {
			return LIN_PAL_ERR_TIMED_OUT;
		}
		return 0;
	}
}

int64_t lin_pal_net_open(uint32_t proto_flags) {
	int is_tcp = (proto_flags & LIN_PAL_NET_TCP) != 0;
	int is_udp = (proto_flags & LIN_PAL_NET_UDP) != 0;
	int is_v4 = (proto_flags & LIN_PAL_NET_IPV4) != 0;
	int is_v6 = (proto_flags & LIN_PAL_NET_IPV6) != 0;
	if (is_tcp == is_udp || is_v4 == is_v6) {
		return LIN_PAL_ERR_INVALID;
	}
	int domain = is_v6 ? AF_INET6 : AF_INET;
	int stype = is_tcp ? SOCK_STREAM : SOCK_DGRAM;
	int fd = socket(domain, stype, 0);
	if (fd < 0) {
		return (int64_t)lin_pal_errno_to_err(errno);
	}
	if (lin_pal_set_nonblock(fd) != 0) {
		int saved = errno;
		close(fd);
		return (int64_t)lin_pal_errno_to_err(saved);
	}
	(void)lin_pal_set_cloexec(fd);
#ifdef SO_NOSIGPIPE
	{
		int one = 1;
		(void)setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &one, (socklen_t)sizeof(one));
	}
#endif
	return (int64_t)fd;
}

int32_t lin_pal_net_bind_listen(int64_t sock, const lin_pal_addr* addr, int32_t backlog) {
	if (sock < 0 || (addr == NULL && backlog < 0)) {
		return LIN_PAL_ERR_INVALID;
	}
	if (addr != NULL) {
		struct sockaddr_storage ss;
		socklen_t slen = 0;
		if (lin_pal_addr_to_sockaddr(addr, &ss, &slen) != 0) {
			return LIN_PAL_ERR_INVALID;
		}
		if (bind((int)sock, (const struct sockaddr*)&ss, slen) != 0) {
			return lin_pal_errno_to_err(errno);
		}
	}
	if (backlog >= 0) {
		if (listen((int)sock, (int)backlog) != 0) {
			return lin_pal_errno_to_err(errno);
		}
	}
	return 0;
}

int64_t lin_pal_net_accept(int64_t listener, lin_pal_addr* out_peer, int64_t timeout_ns) {
	if (listener < 0) {
		return LIN_PAL_ERR_INVALID;
	}
	int64_t deadline = timeout_ns > 0 ? (lin_pal_clock_ns(LIN_PAL_CLOCK_MONOTONIC) + timeout_ns) : 0;
	for (;;) {
		struct sockaddr_storage ss;
		socklen_t slen = (socklen_t)sizeof(ss);
		int cfd = accept((int)listener, (struct sockaddr*)&ss, &slen);
		if (cfd >= 0) {
			if (lin_pal_set_nonblock(cfd) != 0) {
				int saved = errno;
				close(cfd);
				return (int64_t)lin_pal_errno_to_err(saved);
			}
			(void)lin_pal_set_cloexec(cfd);
#ifdef SO_NOSIGPIPE
			{
				int one = 1;
				(void)setsockopt(cfd, SOL_SOCKET, SO_NOSIGPIPE, &one, (socklen_t)sizeof(one));
			}
#endif
			if (out_peer != NULL) {
				(void)lin_pal_sockaddr_to_addr(&ss, slen, out_peer);
			}
			return (int64_t)cfd;
		}
		int err = errno;
		if (err == EINTR) {
			continue;
		}
		if (err == EAGAIN
#if defined(EWOULDBLOCK) && (EWOULDBLOCK != EAGAIN)
			|| err == EWOULDBLOCK
#endif
		) {
			if (timeout_ns < 0) {
				return LIN_PAL_ERR_WOULD_BLOCK;
			}
			int32_t wrc = lin_pal_net_wait_fd((int)listener, POLLIN, timeout_ns, deadline);
			if (wrc != 0) {
				return (int64_t)wrc;
			}
			continue;
		}
		return (int64_t)lin_pal_errno_to_err(err);
	}
}

int32_t lin_pal_net_connect(int64_t sock, const lin_pal_addr* addr, int64_t timeout_ns) {
	if (sock < 0 || addr == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	struct sockaddr_storage ss;
	socklen_t slen = 0;
	if (lin_pal_addr_to_sockaddr(addr, &ss, &slen) != 0) {
		return LIN_PAL_ERR_INVALID;
	}
	int64_t deadline = timeout_ns > 0 ? (lin_pal_clock_ns(LIN_PAL_CLOCK_MONOTONIC) + timeout_ns) : 0;
	int rc = connect((int)sock, (const struct sockaddr*)&ss, slen);
	if (rc == 0) {
		return 0;
	}
	int err = errno;
	if (err == EISCONN) {
		return 0;
	}
	if (err != EINPROGRESS && err != EINTR && err != EALREADY) {
		return lin_pal_errno_to_err(err);
	}
	if (timeout_ns < 0) {
		return LIN_PAL_ERR_WOULD_BLOCK;
	}
	int32_t wrc = lin_pal_net_wait_fd((int)sock, POLLOUT, timeout_ns, deadline);
	if (wrc != 0) {
		return wrc;
	}
	int so_err = 0;
	socklen_t opt_len = (socklen_t)sizeof(so_err);
	if (getsockopt((int)sock, SOL_SOCKET, SO_ERROR, &so_err, &opt_len) != 0) {
		return lin_pal_errno_to_err(errno);
	}
	if (so_err != 0) {
		return lin_pal_errno_to_err(so_err);
	}
	return 0;
}

int64_t lin_pal_net_recv(int64_t sock, uint8_t* dst, size_t cap, lin_pal_addr* out_from, int64_t timeout_ns) {
	if (sock < 0 || (cap > 0 && dst == NULL)) {
		return LIN_PAL_ERR_INVALID;
	}
	uint8_t dummy = 0;
	void* buf_ptr = cap > 0 ? (void*)dst : (void*)&dummy;
	int64_t deadline = timeout_ns > 0 ? (lin_pal_clock_ns(LIN_PAL_CLOCK_MONOTONIC) + timeout_ns) : 0;
	for (;;) {
		ssize_t n;
		if (out_from != NULL) {
			struct sockaddr_storage ss;
			socklen_t slen = (socklen_t)sizeof(ss);
			n = recvfrom((int)sock, buf_ptr, cap, 0, (struct sockaddr*)&ss, &slen);
			if (n >= 0) {
				(void)lin_pal_sockaddr_to_addr(&ss, slen, out_from);
				return (int64_t)n;
			}
		} else {
			n = recv((int)sock, buf_ptr, cap, 0);
			if (n >= 0) {
				return (int64_t)n;
			}
		}
		int err = errno;
		if (err == EINTR) {
			continue;
		}
		if (err == EAGAIN
#if defined(EWOULDBLOCK) && (EWOULDBLOCK != EAGAIN)
			|| err == EWOULDBLOCK
#endif
		) {
			if (timeout_ns < 0) {
				return LIN_PAL_ERR_WOULD_BLOCK;
			}
			int32_t wrc = lin_pal_net_wait_fd((int)sock, POLLIN, timeout_ns, deadline);
			if (wrc != 0) {
				return (int64_t)wrc;
			}
			continue;
		}
		return (int64_t)lin_pal_errno_to_err(err);
	}
}

int64_t lin_pal_net_send(int64_t sock, const uint8_t* src, size_t len, const lin_pal_addr* to, int64_t timeout_ns) {
	if (sock < 0 || (len > 0 && src == NULL)) {
		return LIN_PAL_ERR_INVALID;
	}
	struct sockaddr_storage ss;
	socklen_t slen = 0;
	if (to != NULL && lin_pal_addr_to_sockaddr(to, &ss, &slen) != 0) {
		return LIN_PAL_ERR_INVALID;
	}
	uint8_t dummy = 0;
	const void* buf_ptr = len > 0 ? (const void*)src : (const void*)&dummy;
	int flags = lin_pal_net_send_flags();
	int64_t deadline = timeout_ns > 0 ? (lin_pal_clock_ns(LIN_PAL_CLOCK_MONOTONIC) + timeout_ns) : 0;
	for (;;) {
		ssize_t n;
		if (to != NULL) {
			n = sendto((int)sock, buf_ptr, len, flags, (const struct sockaddr*)&ss, slen);
		} else {
			n = send((int)sock, buf_ptr, len, flags);
		}
		if (n >= 0) {
			return (int64_t)n;
		}
		int err = errno;
		if (err == EINTR) {
			continue;
		}
		if (err == EAGAIN
#if defined(EWOULDBLOCK) && (EWOULDBLOCK != EAGAIN)
			|| err == EWOULDBLOCK
#endif
		) {
			if (timeout_ns < 0) {
				return LIN_PAL_ERR_WOULD_BLOCK;
			}
			int32_t wrc = lin_pal_net_wait_fd((int)sock, POLLOUT, timeout_ns, deadline);
			if (wrc != 0) {
				return (int64_t)wrc;
			}
			continue;
		}
		return (int64_t)lin_pal_errno_to_err(err);
	}
}

int32_t lin_pal_net_setopt(int64_t sock, uint32_t opt, int64_t val) {
	if (sock < 0) {
		return LIN_PAL_ERR_INVALID;
	}
	int iv = val != 0 ? 1 : 0;
	switch (opt) {
	case LIN_PAL_SOCKOPT_NODELAY:
		if (setsockopt((int)sock, IPPROTO_TCP, TCP_NODELAY, &iv, (socklen_t)sizeof(iv)) != 0) {
			return lin_pal_errno_to_err(errno);
		}
		return 0;
	case LIN_PAL_SOCKOPT_KEEPALIVE:
		if (setsockopt((int)sock, SOL_SOCKET, SO_KEEPALIVE, &iv, (socklen_t)sizeof(iv)) != 0) {
			return lin_pal_errno_to_err(errno);
		}
		return 0;
	case LIN_PAL_SOCKOPT_REUSEADDR:
		if (setsockopt((int)sock, SOL_SOCKET, SO_REUSEADDR, &iv, (socklen_t)sizeof(iv)) != 0) {
			return lin_pal_errno_to_err(errno);
		}
		return 0;
	case LIN_PAL_SOCKOPT_V6ONLY:
#ifdef IPV6_V6ONLY
		if (setsockopt((int)sock, IPPROTO_IPV6, IPV6_V6ONLY, &iv, (socklen_t)sizeof(iv)) != 0) {
			return lin_pal_errno_to_err(errno);
		}
		return 0;
#else
		return LIN_PAL_ERR_UNSUPPORTED;
#endif
	case LIN_PAL_SOCKOPT_SHUTDOWN_READ:
		if (shutdown((int)sock, SHUT_RD) != 0) {
			return lin_pal_errno_to_err(errno);
		}
		return 0;
	case LIN_PAL_SOCKOPT_SHUTDOWN_WRITE:
		if (shutdown((int)sock, SHUT_WR) != 0) {
			return lin_pal_errno_to_err(errno);
		}
		return 0;
	case LIN_PAL_SOCKOPT_SHUTDOWN_BOTH:
		if (shutdown((int)sock, SHUT_RDWR) != 0) {
			return lin_pal_errno_to_err(errno);
		}
		return 0;
	default:
		return LIN_PAL_ERR_INVALID;
	}
}

int32_t lin_pal_net_getaddr(int64_t sock, int32_t peer, lin_pal_addr* out_addr) {
	if (sock < 0 || out_addr == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	struct sockaddr_storage ss;
	socklen_t slen = (socklen_t)sizeof(ss);
	int rc = peer != 0
		? getpeername((int)sock, (struct sockaddr*)&ss, &slen)
		: getsockname((int)sock, (struct sockaddr*)&ss, &slen);
	if (rc != 0) {
		return lin_pal_errno_to_err(errno);
	}
	if (lin_pal_sockaddr_to_addr(&ss, slen, out_addr) != 0) {
		return LIN_PAL_ERR_UNSUPPORTED;
	}
	return 0;
}

int32_t lin_pal_net_close(int64_t sock) {
	if (sock < 0) {
		return LIN_PAL_ERR_INVALID;
	}
	if (close((int)sock) != 0) {
		return lin_pal_errno_to_err(errno);
	}
	return 0;
}

int32_t lin_pal_net_poll(lin_pal_poll_item* items, size_t count, int64_t timeout_ns) {
	if (count > 0 && items == NULL) {
		return LIN_PAL_ERR_INVALID;
	}
	if (count == 0) {
		if (timeout_ns > 0) {
			lin_pal_sleep_ns(timeout_ns);
		}
		return 0;
	}
	struct pollfd stack_pfds[64];
	struct pollfd* pfds = stack_pfds;
	struct pollfd* heap_pfds = NULL;
	if (count > 64) {
		heap_pfds = (struct pollfd*)malloc(count * sizeof(struct pollfd));
		if (heap_pfds == NULL) {
			return LIN_PAL_ERR_OTHER;
		}
		pfds = heap_pfds;
	}
	for (size_t i = 0; i < count; i++) {
		pfds[i].fd = items[i].sock >= 0 ? (int)items[i].sock : -1;
		short ev = 0;
		if ((items[i].events & LIN_PAL_POLL_IN) != 0) {
			ev |= POLLIN;
		}
		if ((items[i].events & LIN_PAL_POLL_OUT) != 0) {
			ev |= POLLOUT;
		}
		pfds[i].events = ev;
		pfds[i].revents = 0;
		items[i].revents = 0;
	}
	int64_t deadline = timeout_ns > 0 ? (lin_pal_clock_ns(LIN_PAL_CLOCK_MONOTONIC) + timeout_ns) : 0;
	int rc = 0;
	for (;;) {
		int ms = -1;
		if (timeout_ns == 0) {
			ms = 0;
		} else if (timeout_ns > 0) {
			int64_t rem = deadline - lin_pal_clock_ns(LIN_PAL_CLOCK_MONOTONIC);
			if (rem <= 0) {
				rc = 0;
				break;
			}
			ms = lin_pal_ns_to_poll_ms(rem);
		}
		rc = poll(pfds, (nfds_t)count, ms);
		if (rc < 0 && errno == EINTR) {
			continue;
		}
		break;
	}
	if (rc < 0) {
		int saved = errno;
		free(heap_pfds);
		return lin_pal_errno_to_err(saved);
	}
	for (size_t i = 0; i < count; i++) {
		uint32_t rev = 0;
		if ((pfds[i].revents & POLLIN) != 0) {
			rev |= LIN_PAL_POLL_IN;
		}
		if ((pfds[i].revents & POLLOUT) != 0) {
			rev |= LIN_PAL_POLL_OUT;
		}
		if ((pfds[i].revents & (POLLERR | POLLNVAL)) != 0) {
			rev |= LIN_PAL_POLL_ERR;
		}
		if ((pfds[i].revents & POLLHUP) != 0) {
			rev |= LIN_PAL_POLL_HUP;
		}
		items[i].revents = rev;
	}
	free(heap_pfds);
	return (int32_t)rc;
}

#endif /* LIN_PAL_ENABLE_NET */
