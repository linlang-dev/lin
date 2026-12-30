# 移植 Lin 到新操作系统（PAL 抽象层指南）

本指南定义 Lin 的**双层 PAL（Platform Abstraction Layer）契约**、表驱动 OS 常量与 ELF 元数据收口规范，以及将 Lin 移植到**新 POSIX OS** 或 **非 POSIX 自研 OS** 的标准流程。

---

## 1. 目标能力矩阵与零虚假桩铁律

Lin 标准库（`std/`）全部能力裁剪严格绑定 **`BuildTarget.HAS_*` 能力位**（而非硬编码 OS 枚举），严守「**绝不提供虚假运行时桩**」铁律：未声明的能力一律在编译期由 `SEM065` 拦截，已声明的能力自动解锁对应 `std` 模块。

| 目标类型 | 示例 Target | `HAS_GC` | `HAS_THREADS` | `HAS_FS` | `HAS_PROCESS` | `HAS_NET` | TLS 模型 | 典型产物 |
|---|---|---:|---:|---:|---:|---:|---|---|
| 裸机 / UEFI | `x86_64-none` / `aarch64-uefi` | `false` | `false` | `false` | `false` | `false` | 无 | 静态 `.elf` / `.efi` |
| 浏览器 / JS | `wasm32-none` / `js` | `true`（单线程） | `false` | `false` | `false` | `false` | 全局静态 | `.wasm` / `.mjs` |
| WASI | `wasm32-wasi` | `true`（单线程） | `false` | `true` | `true` | `false` | 全局静态 | `.wasm` |
| 自研 OS（Tier 0 / 可选 Tier 1） | `x86_64-custom` / `aarch64-custom` | `true`（单线程） | `false` | 默认 `false`（`-P pal_fs=true`） | 默认 `false`（`-P pal_process=true`） | `false` | 非 `PT_TLS` 全局静态 | `--static` `.a` + `lin_pal.h` |
| 宿主原生 OS | `linux` / `macos` / `windows` / `freebsd` / `android` / `ohos` / `ios` | `true`（多线程 STW） | `true` | `true` | `true` | `true` | `PT_TLS` / OS TLS | 可执行文件 / `.so` / `.a` |

只要目标点亮 `HAS_GC = true`（即便 `HAS_THREADS/FS/NET/PROCESS` 全为 `false`），即可**零改动复用**全部 `core.*` 以及全部纯 GC 标准库：`std.alloc`、`std.bytes`、`std.strings`、`std.json`、`std.serde`、`std.crypto`、`std.encoding`、`std.hash`、`std.io`、`std.path`、`std.testing`。

---

## 2. Tier 0 最小自举 PAL 契约（10 个 C ABI 原语：8 必选 + 2 可选）

权威契约定义在 [`runtime/pal/pal_contract.lin`](../runtime/pal/pal_contract.lin)，配套独立 C 头文件为 [`runtime/pal/lin_pal.h`](../runtime/pal/lin_pal.h)（零 POSIX 头文件依赖，仅依赖 `<stddef.h>` / `<stdint.h>`），参考实现见 [`runtime/pal/lin_pal_posix_stub.c`](../runtime/pal/lin_pal_posix_stub.c)（POSIX 模板）。

| # | C ABI 符号 | 级别 | 单线程 GC 必需 | C 签名与契约语义 |
|---:|---|---|:---:|---|
| 1 | `lin_pal_alloc_pages` | 必需 | 是 | `void* lin_pal_alloc_pages(size_t bytes, size_t align)` — 分配按 `align`（2 的幂，≥ 页大小）对齐且清零的虚拟内存；OOM 返回 `NULL` |
| 2 | `lin_pal_free_pages` | 必需 | 是 | `void lin_pal_free_pages(void* ptr, size_t bytes)` — 释放由 `lin_pal_alloc_pages` 分配的内存 |
| 3 | `lin_pal_write` | 必需 | 是 | `int64_t lin_pal_write(int32_t stream, const uint8_t* data, size_t len)` — 写 UTF-8 字节到 `stream`（`LIN_PAL_STDOUT=1` / `LIN_PAL_STDERR=2`）；返回已写字节数或负错误码 |
| 4 | `lin_pal_exit` | 必需 | 是 | `void lin_pal_exit(int32_t code)` — 以状态码 `code` 正常退出进程（不返回） |
| 5 | `lin_pal_abort` | 必需 | 是 | `void lin_pal_abort(void)` — 不可恢复 panic / OOM 时立即中止（不返回） |
| 6 | `lin_pal_clock_ns` | 必需 | 是 | `int64_t lin_pal_clock_ns(int32_t kind)` — 读取纳秒时钟（`LIN_PAL_CLOCK_MONOTONIC=0` 单调时钟 / `LIN_PAL_CLOCK_WALL=1` Unix 纪元时钟） |
| 7 | `lin_pal_random_bytes` | 必需 | 是 | `int32_t lin_pal_random_bytes(uint8_t* dst, size_t len)` — 填充密码学安全随机字节（Map 哈希种子、`std.rand`、`std.crypto`）；成功返回 `0` |
| 8 | `lin_pal_stack_bounds` | 必需 | 否（可返回 0） | `int32_t lin_pal_stack_bounds(uintptr_t* out_low, uintptr_t* out_high)` — 查询当前线程栈边界 `[low, high)`；单线程 GC 可将两输出置 0 并返回 `0` |
| 9 | `lin_pal_yield` | 可选 | 否 | `void lin_pal_yield(void)` — 协作让出 CPU 提示（单核/单线程可空实现） |
| 10 | `lin_pal_sleep_ns` | 可选 | 否 | `void lin_pal_sleep_ns(int64_t ns)` — 休眠 `ns` 纳秒（无定时器需求时可空实现） |

---

## 3. Tier 1 并发 / 网络 / 文件系统 / 进程契约

Tier 1 原语仅在目标声明对应 `BuildTarget.HAS_*` 能力位时启用：

| 域 | 绑定能力位 | 职责与实现要点 |
|---|---|---|
| 线程与同步 | `HAS_THREADS` | OS 线程创建/回收（`pthread_create`/`join`）、互斥锁与条件变量、TLS 线程析构器、GC STW 安全点协作 |
| 异步 Netpoller | `HAS_NET` | `epoll`（Linux/Android/OHOS）、`kqueue`（macOS/FreeBSD）、IOCP（Windows）；Phase 2 `posix-generic` 将提供基于 POSIX `poll(2)` 的通用后端（注意水平触发 LT 必须在唤醒后立即摘除兴趣位防止 100% CPU 忙等） |
| 文件系统 | `HAS_FS` | 宿主 OS 走原生 POSIX/Win32；`*-custom` 可通过 `-P pal_fs=true` 按需启用 8 符号可选 Tier 1 FS PAL 契约（见下表） |
| 进程与信号 | `HAS_PROCESS` | 宿主 OS 走原生 POSIX/Win32；`*-custom` 可通过 `-P pal_process=true` 按需启用 7 符号可选 Tier 1 Process PAL 契约（见下表，信号 API 诚实返回 `Unsupported`） |
| CPU 特性探测 | 无（零 GC） | [`core/cpu/cpu.lin`](../core/cpu/cpu.lin) 对未知/自定义 OS 自动安全回退至 `BaselineFeatureMask()`（AArch64 为 `FEAT_ASIMD`，其他非 x86_64 架构为 `0`），绝不发出非法 OS syscall |

### 3.1 `*-custom` 可选 Tier 1 文件系统 PAL 契约（8 个 C ABI 符号，按需启用）

默认情况下，`x86_64-custom` 与 `aarch64-custom` 严格保持 `BuildTarget.HAS_FS == false` 与 **10 符号 Tier 0 纯内存契约**，不引入任何文件系统符号。若自研 OS 希望解锁 `std.fs`（例如原生运行/自举 `lin` 编译器），可通过 `-P pal_fs=true`（或在 `lin.toml` 的 `[params]` 中配置 `pal_fs = "true"`）按需启用 `BuildTarget.HAS_FS == true`，并在宿主侧额外实现 [`runtime/pal/lin_pal.h`](../runtime/pal/lin_pal.h) 中声明的以下 8 个 `lin_pal_fs_*` 原语（`std/fs/fs_custom.lin` 仅绑定此 8 符号，未覆盖的 `Seek`/`Sync`/`Rename`/`ReadLink` 诚实返回 `IoErrorKind.Unsupported`，零虚假桩）：

| # | C ABI 符号 | C 签名与契约语义 |
|---:|---|---|
| 1 | `lin_pal_fs_open` | `int64_t lin_pal_fs_open(const uint8_t* path, size_t path_len, uint32_t flags)` — 按可移植 `LIN_PAL_FS_*` 标志打开路径；成功返回非负句柄（`>= 0`），失败返回负 `LIN_PAL_ERR_*` |
| 2 | `lin_pal_fs_read` | `int64_t lin_pal_fs_read(int64_t handle, uint8_t* dst, size_t cap)` — 读取最多 `cap` 字节；返回已读字节数（EOF 为 `0`）或负 `LIN_PAL_ERR_*` |
| 3 | `lin_pal_fs_write` | `int64_t lin_pal_fs_write(int64_t handle, const uint8_t* src, size_t len)` — 写入最多 `len` 字节；返回已写字节数或负 `LIN_PAL_ERR_*` |
| 4 | `lin_pal_fs_close` | `int32_t lin_pal_fs_close(int64_t handle)` — 关闭文件句柄；成功返回 `0` |
| 5 | `lin_pal_fs_stat` | `int32_t lin_pal_fs_stat(const uint8_t* path, size_t path_len, int32_t follow_links, int64_t* out_size, int64_t* out_kind)` — 查询条目字节大小与 `LIN_PAL_FS_KIND_*`（`follow_links != 0` 跟随符号链接） |
| 6 | `lin_pal_fs_readdir` | `int64_t lin_pal_fs_readdir(const uint8_t* path, size_t path_len, uint8_t* buf, size_t buf_cap)` — 以 `name1\0name2\0...` 写入目录项（不含 `.`/`..`）；缓冲区不足时返回所需字节数 `> buf_cap` 由调用方扩容重试 |
| 7 | `lin_pal_fs_mkdir` | `int32_t lin_pal_fs_mkdir(const uint8_t* path, size_t path_len)` — 创建单级目录（非递归）；已存在返回 `LIN_PAL_ERR_EXISTS` |
| 8 | `lin_pal_fs_remove` | `int32_t lin_pal_fs_remove(const uint8_t* path, size_t path_len)` — 删除文件、符号链接或空目录 |

错误码与模式常量均在 `runtime/pal/lin_pal.h` 定义（`LIN_PAL_FS_READ/WRITE/CREATE/TRUNC/APPEND`、`LIN_PAL_FS_KIND_FILE/DIR/SYMLINK/OTHER`、`LIN_PAL_ERR_NOT_FOUND`..`LIN_PAL_ERR_ADDR_IN_USE`），零 POSIX 头文件依赖。参考实现见 `runtime/pal/lin_pal_posix_stub.c`（加 `-DLIN_PAL_ENABLE_FS` 编译即可启用全部 8 个符号）。

### 3.2 `*-custom` 可选 Tier 1 进程 PAL 契约（7 个 C ABI 符号，按需启用）

默认情况下，`x86_64-custom` 与 `aarch64-custom` 严格保持 `BuildTarget.HAS_PROCESS == false` 与 **10 符号 Tier 0 纯内存契约**，不引入任何进程符号。通过 `-P pal_process=true`（或在 `lin.toml` 的 `[params]` 中配置 `pal_process = "true"`）可按需点亮 `BuildTarget.HAS_PROCESS == true`，由 `std/os/os_custom.lin` 与 `std/process/process_custom.lin` 仅绑定以下 7 个 `lin_pal_proc_*` 原语（子进程管道仅在同时开启 `-P pal_fs=true` 时复用 `lin_pal_fs_{read,write,close}`；`SetEnv`/`UnsetEnv`/`Executable`/信号 API 诚实返回 `IoErrorKind.Unsupported`）：

| # | C ABI 符号 | C 签名与契约语义 |
|---:|---|---|
| 1 | `lin_pal_proc_args` | `int64_t lin_pal_proc_args(uint8_t* buf, size_t cap)` — 将 `argv` 按 `arg0\0arg1\0...` 写入 `buf`；不足时返回所需字节数 `> cap` |
| 2 | `lin_pal_proc_env` | `int64_t lin_pal_proc_env(const uint8_t* key, size_t key_len, uint8_t* dst, size_t cap)` — `key != NULL` 查单项（未设置返 `LIN_PAL_ERR_NOT_FOUND`），`key == NULL` 枚举 `KEY=VAL\0...` |
| 3 | `lin_pal_proc_getcwd` | `int64_t lin_pal_proc_getcwd(uint8_t* dst, size_t cap)` — 写入当前工作目录 UTF-8 字节（无末尾 NUL）；不足返回所需长度 `> cap` |
| 4 | `lin_pal_proc_chdir` | `int32_t lin_pal_proc_chdir(const uint8_t* path, size_t path_len)` — 切换当前工作目录；成功返回 `0` |
| 5 | `lin_pal_proc_spawn` | `int64_t lin_pal_proc_spawn(const uint8_t* nul_argv, size_t argv_bytes, const uint8_t* cwd, size_t cwd_len, uint32_t stdio_flags, int64_t* out_pipes3)` — 启动子进程，返回非负句柄或负错误码 |
| 6 | `lin_pal_proc_wait` | `int32_t lin_pal_proc_wait(int64_t handle, int32_t nonblock, int32_t* out_exit_code)` — 阻塞/非阻塞等待退出；已退出返 `0` 并释放句柄，运行中返 `LIN_PAL_ERR_WOULD_BLOCK` |
| 7 | `lin_pal_proc_kill` | `int32_t lin_pal_proc_kill(int64_t handle)` — 强制终止子进程；成功返回 `0` |

参考实现见 `runtime/pal/lin_pal_posix_stub.c`（加 `-DLIN_PAL_ENABLE_PROCESS` 编译启用，可与 `-DLIN_PAL_ENABLE_FS` 独立或组合启用）。

---

## 4. 新增 POSIX OS 移植清单（表驱动）

Phase 1 已将运行时 OS 常量/结构体偏移与目标 ELF 链接元数据收口为表驱动单一事实源。接入一个新 POSIX OS（例如 Phase 2 计划验证的 NetBSD / OpenBSD）按以下 4 步推进：

### 第 1 步：登记目标枚举与 ELF 链接元数据（`compiler/target/`）

1. 在 `compiler/target/target.lin` 的 `BinTargetOS`、`ParseBinTargetOS`、`OsName`、`IsUnix`、`IsLinuxLike`、`Format` 中登记新 OS；
2. 在 [`compiler/target/elf_meta.lin`](../compiler/target/elf_meta.lin) 的 `ElfLinkMetaForTarget(spec)` 新增一行表项，声明 `PT_INTERP` 动态加载器路径、`DT_NEEDED` 默认 libc SONAME 与系统库白名单：

```lin
if spec.IsMyBsd() {
	return ElfLinkMeta{
		interp: "/libexec/ld.elf_so"
		defaultLibc: "libc.so.12"
		systemLibs: ["libc.so.12", "libpthread.so.1", "libm.so.0"]
		supportsDirectLinuxSyscall: false
		usesPtTls: true
		supportsDynamicLinking: true
	}
}
```

### 第 2 步：填写表驱动 OS 常量与结构体偏移（`runtime/native/native_unix_abi.lin` & `runtime/pal/pal_contract.lin`）

用目标系统的 C 编译器跑一小段 `offsetof` 探测程序核对以下字段后，同时填入 [`runtime/native/native_unix_abi.lin`](../runtime/native/native_unix_abi.lin) 与 [`runtime/pal/pal_contract.lin`](../runtime/pal/pal_contract.lin) 的 `LookupUnixPalLayout`：

```lin
// 表驱动常量模板（以典型 64 位 BSD 为例，请用目标系统头文件实测 offsetof）
UnixPalLayout{
	osName: "mybsd"
	archName: "x86_64"
	isBsdFamily: true
	mmapAnonFlags: 0x1002       // MAP_PRIVATE | MAP_ANON
	pageSize: 4096              // 或 16384（Apple / LoongArch64）
	madviseFreeAdvice: 5        // MADV_FREE (BSD) 或 MADV_DONTNEED=4 (Linux)
	scavengeZeroFills: false    // MADV_DONTNEED 为 true，MADV_FREE 为 false
	clockMonotonicId: 3         // CLOCK_MONOTONIC
	scNprocessorsOnln: 58       // _SC_NPROCESSORS_ONLN
	supportsCgroupQuota: false
	sigBus: 10
	sigUsr1: 30
	sigUsr2: 31
	oNonBlock: 0x0004           // O_NONBLOCK
	errnoNotEmpty: 66           // ENOTEMPTY
	direntNameOff: 24           // offsetof(struct dirent, d_name)
	statModeOff: 24             // offsetof(struct stat, st_mode)
	statModeWidth: 2            // sizeof(st_mode): 2 或 4
	statSizeOff: 112            // offsetof(struct stat, st_size)
	sigAltStackSizeOff: 8       // offsetof(stack_t, ss_size)
	sigAltStackFlagsOff: 16     // offsetof(stack_t, ss_flags)
	sigActionHandlerOff: 0      // offsetof(struct sigaction, sa_handler)
	sigActionFlagsOff: 8        // offsetof(struct sigaction, sa_flags)
	sigActionRestartFlag: 0x0002
	solSocket: 0xFFFF
	soReuseAddr: 0x0004
	soKeepAlive: 0x0008
	afInet: 2
	afInet6: 28
	afUnix: 1
	sockStream: 1
	sockDgram: 2
}
```

### 第 3 步：确认 `core/cpu/cpu.lin` 零非法 syscall

[`core/cpu/cpu.lin`](../core/cpu/cpu.lin) 已默认把未知/新 OS 收敛至 `BaselineFeatureMask()`：
- `x86_64`：仅执行用户态无特权 `CPUID` / `XGETBV(0)`，不依赖 OS syscall；
- `aarch64`：仅在 `HAS_FS` 且为 Linux/Android/OHOS 或 `HAS_THREADS` 且为 Apple/Windows 时才调用 OS 探测，其余 OS 自动安全回退至 `FEAT_ASIMD`；
- `riscv64` / `loongarch64` / `wasm32` / 其他架构：返回 `0u64`。

### 第 4 步：运行分层移植冒烟与防腐门禁

```sh
# 1. 目标元数据与 PAL 契约单测
lin test --no-cache compiler/target runtime/pal core/cpu

# 2. 跨目标语义与条件编译防腐校验
lin check --include-tests --target x86_64-freebsd core/cpu compiler/target runtime/pal
lin check --target wasm32-wasi core/cpu compiler/target runtime/pal
lin check --target wasm32-none core/cpu compiler/target runtime/pal
```

---

## 5. 自研 / 非 POSIX OS 接入示例（静态库 + `lin_pal.h`）

自研操作系统通常不具备完整 POSIX/glibc 与标准动态链接器。推荐集成形态为**静态库（`--static` `.a`）+ 外部 C 实现 10 个 Tier 0 `lin_pal_*` 符号**（`--target x86_64-custom` / `aarch64-custom` 内置单线程 GC 与非 `PT_TLS` 降级，免改编译器）；如需启用 `std.fs`，额外传 `-P pal_fs=true` 并实现 8 个 `lin_pal_fs_*` 钩子：

```sh
# 1a. Tier 0 纯内存静态库（默认：严格 10 个 lin_pal_* 符号）
lin build --target x86_64-custom --static app/ -o libapp.a
nm -u libapp.a | grep -vE 'lin_pal_(alloc_pages|free_pages|write|exit|abort|clock_ns|random_bytes|stack_bounds|yield|sleep_ns)$'
cc -std=c11 -Wall -Wextra -Werror -Iruntime/pal os_entry.c runtime/pal/lin_pal_posix_stub.c libapp.a -o my_os_app

# 1b. 按需启用 Tier 1 FS（-P pal_fs=true：10 Tier 0 + 8 Tier 1 FS = 18 个 lin_pal_* 符号）
lin build --target x86_64-custom --static -P pal_fs=true fs_app/ -o libfs_app.a
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_FS -Iruntime/pal os_entry.c runtime/pal/lin_pal_posix_stub.c libfs_app.a -o my_os_fs_app

# 1c. 按需启用 Tier 1 Process（-P pal_process=true：10 Tier 0 + 7 Tier 1 Process = 17 个 lin_pal_* 符号；叠加 -P pal_fs=true 解锁子进程管道）
lin build --target x86_64-custom --static -P pal_process=true proc_app/ -o libproc_app.a
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_PROCESS -Iruntime/pal os_entry.c runtime/pal/lin_pal_posix_stub.c libproc_app.a -o my_os_proc_app
```

验证参考桩 `runtime/pal/lin_pal_posix_stub.c` 可直接用宿主机 C 编译器多组合语法校验（Tier 0 / FS / Process / FS+Process）：

```sh
cc -std=c11 -Wall -Wextra -Werror -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier0.o
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_FS -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier1_fs.o
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_PROCESS -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier1_proc.o
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_FS -DLIN_PAL_ENABLE_PROCESS -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier1_fs_proc.o
```
