# 移植 Lin 到新操作系统（PAL 抽象层指南）

本指南定义 Lin 的**双层 PAL（Platform Abstraction Layer）契约**、表驱动 OS 常量与 ELF 元数据收口规范，以及将 Lin 移植到**新 POSIX OS** 或 **非 POSIX 自研 OS** 的标准流程。

---

## 1. 目标能力矩阵与零虚假桩铁律

Lin 标准库（`std/`）全部能力裁剪严格绑定 **`BuildTarget.HAS_*` 能力位**（而非硬编码 OS 枚举），严守「**绝不提供虚假运行时桩**」铁律：未声明的能力一律在编译期由 `SEM065` 拦截，已声明的能力自动解锁对应 `std` 模块。

| 目标类型 | 示例 Target | `!IS_BARE`（GC） | `HAS_THREADS` | `HAS_FS` | `HAS_PROCESS` | `HAS_NET` | TLS 模型 | 典型产物 |
|---|---|---:|---:|---:|---:|---:|---|---|
| 裸机 / UEFI | `x86_64-none` / `aarch64-uefi` | `false` | `false` | `false` | `false` | `false` | 无 | 静态 `.elf` / `.efi` |
| 浏览器 / JS | `wasm32-none` / `js` | `true`（单线程） | `false` | `false` | `false` | `false` | 全局静态 | `.wasm` / `.mjs` |
| WASI | `wasm32-wasi` | `true`（单线程） | `false` | `true` | `true` | `false` | 全局静态 | `.wasm` |
| 自研 OS（Tier 0 / 可选 4 域 Tier 1） | `x86_64-custom` / `aarch64-custom` | `true`（默认单线程；`-P pal_threads=true` 解锁并发 GC） | 默认 `false`（`-P pal_threads=true`） | 默认 `false`（`-P pal_fs=true`） | 默认 `false`（`-P pal_process=true`） | 默认 `false`（`-P pal_net=true`） | 非 `PT_TLS`（全局静态 / `lin_pal_tls_*`） | `--static` `.a` + `lin_pal.h` |
| 宿主原生 OS | `linux` / `macos` / `windows` / `freebsd` / `android` / `ohos` / `ios` | `true`（多线程 STW） | `true` | `true` | `true` | `true` | `PT_TLS` / OS TLS | 可执行文件 / `.so` / `.a` |

只要目标满足 `!BuildTarget.IS_BARE`（即具备托管运行时，即便 `HAS_THREADS/FS/NET/PROCESS` 全为 `false`），即可**零改动复用**全部 `core.*` 以及全部纯 GC 标准库：`std.bytes`、`std.strings`、`std.json`、`std.serde`、`std.crypto`、`std.encoding`、`std.hash`、`std.io`、`std.path`、`std.testing`。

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
| 线程与同步 | `HAS_THREADS` | 宿主 OS 走原生 POSIX/Win32；`*-custom` 可通过 `-P pal_threads=true` 按需启用 7 符号 Futex + TLS 槽契约（见 3.3，驱动 M:N 调度器与并发 GC，零 `PT_TLS`） |
| 异步网络 | `HAS_NET` | 宿主 OS 走 `epoll`/`kqueue`/IOCP/`poll(2)`；`*-custom` 可通过 `-P pal_net=true` 按需启用 10 符号网络契约（见 3.4，不强依赖 `pal_threads`/`pal_fs`） |
| 文件系统 | `HAS_FS` | 宿主 OS 走原生 POSIX/Win32；`*-custom` 可通过 `-P pal_fs=true` 按需启用 11 符号可选 Tier 1 FS PAL 契约（见下表） |
| 进程与信号 | `HAS_PROCESS` | 宿主 OS 走原生 POSIX/Win32；`*-custom` 可通过 `-P pal_process=true` 按需启用 9 符号可选 Tier 1 Process PAL 契约（见下表，信号 API 诚实返回 `Unsupported`） |
| CPU 特性探测 | 无（零 GC） | [`core/cpu/cpu.lin`](../core/cpu/cpu.lin) 对未知/自定义 OS 自动安全回退至 `BaselineFeatureMask()`（AArch64 为 `FEAT_ASIMD`，其他非 x86_64 架构为 `0`），绝不发出非法 OS syscall |

### 3.1 `*-custom` 可选 Tier 1 文件系统 PAL 契约（11 个 C ABI 符号，按需启用）

默认情况下，`x86_64-custom` 与 `aarch64-custom` 严格保持 `BuildTarget.HAS_FS == false` 与 **10 符号 Tier 0 纯内存契约**，不引入任何文件系统符号。若自研 OS 希望解锁 `std.fs`（例如原生运行/自举 `lin` 编译器），可通过 `-P pal_fs=true`（或在 `lin.toml` 的 `[params]` 中配置 `pal_fs = "true"`）按需启用 `BuildTarget.HAS_FS == true`，并在宿主侧额外实现 [`runtime/pal/lin_pal.h`](../runtime/pal/lin_pal.h) 中声明的以下 11 个 `lin_pal_fs_*` 原语（`std/fs/fs_custom.lin` 仅绑定此 11 符号，未覆盖的 `ReadLink` 诚实返回 `IoErrorKind.Unsupported`，零虚假桩）：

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
| 9 | `lin_pal_fs_rename` | `int32_t lin_pal_fs_rename(const uint8_t* from, size_t from_len, const uint8_t* to, size_t to_len)` — 原子重命名/替换路径（支持编译器 `.lmod`/`.rtir` 与产物原子提交）；成功返回 `0` |
| 10 | `lin_pal_fs_seek` | `int64_t lin_pal_fs_seek(int64_t handle, int64_t offset, int32_t whence)` — 定位文件游标（`LIN_PAL_SEEK_SET=0` / `LIN_PAL_SEEK_CUR=1` / `LIN_PAL_SEEK_END=2`）；返回新绝对字节偏移或负 `LIN_PAL_ERR_*` |
| 11 | `lin_pal_fs_sync` | `int32_t lin_pal_fs_sync(int64_t handle)` — 将文件数据与元数据刷新落盘（`fsync`）；成功返回 `0` |

错误码与模式常量均在 `runtime/pal/lin_pal.h` 定义（`LIN_PAL_FS_READ/WRITE/CREATE/TRUNC/APPEND`、`LIN_PAL_SEEK_SET/CUR/END`、`LIN_PAL_FS_KIND_FILE/DIR/SYMLINK/OTHER`、`LIN_PAL_ERR_NOT_FOUND`..`LIN_PAL_ERR_ADDR_IN_USE`），零 POSIX 头文件依赖。参考实现见 `runtime/pal/lin_pal_posix_stub.c`（加 `-DLIN_PAL_ENABLE_FS` 编译即可启用全部 11 个符号）。

### 3.2 `*-custom` 可选 Tier 1 进程 PAL 契约（9 个 C ABI 符号，按需启用）

默认情况下，`x86_64-custom` 与 `aarch64-custom` 严格保持 `BuildTarget.HAS_PROCESS == false` 与 **10 符号 Tier 0 纯内存契约**，不引入任何进程符号。通过 `-P pal_process=true`（或在 `lin.toml` 的 `[params]` 中配置 `pal_process = "true"`）可按需点亮 `BuildTarget.HAS_PROCESS == true`，由 `std/os/os_custom.lin` 与 `std/process/process_custom.lin` 仅绑定以下 9 个 `lin_pal_proc_*` 原语（子进程管道仅在同时开启 `-P pal_fs=true` 时复用 `lin_pal_fs_{read,write,close}`；`Executable` 与信号 API 诚实返回 `IoErrorKind.Unsupported`）：

| # | C ABI 符号 | C 签名与契约语义 |
|---:|---|---|
| 1 | `lin_pal_proc_args` | `int64_t lin_pal_proc_args(uint8_t* buf, size_t cap)` — 将 `argv` 按 `arg0\0arg1\0...` 写入 `buf`；不足时返回所需字节数 `> cap` |
| 2 | `lin_pal_proc_env` | `int64_t lin_pal_proc_env(const uint8_t* key, size_t key_len, uint8_t* dst, size_t cap)` — `key != NULL` 查单项（未设置返 `LIN_PAL_ERR_NOT_FOUND`），`key == NULL` 枚举 `KEY=VAL\0...` |
| 3 | `lin_pal_proc_getcwd` | `int64_t lin_pal_proc_getcwd(uint8_t* dst, size_t cap)` — 写入当前工作目录 UTF-8 字节（无末尾 NUL）；不足返回所需长度 `> cap` |
| 4 | `lin_pal_proc_chdir` | `int32_t lin_pal_proc_chdir(const uint8_t* path, size_t path_len)` — 切换当前工作目录；成功返回 `0` |
| 5 | `lin_pal_proc_spawn` | `int64_t lin_pal_proc_spawn(const uint8_t* nul_argv, size_t argv_bytes, const uint8_t* cwd, size_t cwd_len, const uint8_t* nul_env, size_t env_bytes, uint32_t stdio_flags, int64_t* out_pipes3)` — 启动子进程，返回非负句柄或负错误码；`nul_env == NULL` 继承父进程环境，非 `NULL` 时按 `KEY=VAL\0...` 精确设定子进程环境（`env_bytes == 0` 表示空环境） |
| 6 | `lin_pal_proc_wait` | `int32_t lin_pal_proc_wait(int64_t handle, int32_t nonblock, int32_t* out_exit_code)` — 阻塞/非阻塞等待退出；已退出返 `0` 并释放句柄，运行中返 `LIN_PAL_ERR_WOULD_BLOCK` |
| 7 | `lin_pal_proc_kill` | `int32_t lin_pal_proc_kill(int64_t handle)` — 强制终止子进程；成功返回 `0` |
| 8 | `lin_pal_proc_setenv` | `int32_t lin_pal_proc_setenv(const uint8_t* key, size_t key_len, const uint8_t* val, size_t val_len)` — 设置当前进程环境变量（`val == NULL` 时删除 `key`）；成功返回 `0` |
| 9 | `lin_pal_proc_read_stdin` | `int64_t lin_pal_proc_read_stdin(uint8_t* dst, size_t cap)` — 从标准输入读取最多 `cap` 字节；返回已读字节数（EOF 为 `0`）或负 `LIN_PAL_ERR_*` |

参考实现见 `runtime/pal/lin_pal_posix_stub.c`（加 `-DLIN_PAL_ENABLE_PROCESS` 编译启用，可与 `-DLIN_PAL_ENABLE_FS` 独立或组合启用）。

### 3.3 `*-custom` 可选 Tier 1 线程与并发 PAL 契约（7 个 C ABI 符号，按需启用）

默认情况下，`x86_64-custom` 与 `aarch64-custom` 严格保持 `BuildTarget.HAS_THREADS == false`、单线程 GC 与 **10 符号 Tier 0 纯内存契约**。通过 `-P pal_threads=true`（或在 `lin.toml` 的 `[params]` 中配置 `pal_threads = "true"`）可按需点亮 `BuildTarget.HAS_THREADS == true`，以 Futex 极简核 + 线程槽 TLS（槽 0 承载编译器 `@ThreadLocal`，严格 **0 `PT_TLS` / `.tdata` / `.tbss`**）驱动 Lin 的 M:N 调度器、并发三色 GC 及 `spawn`/`Channel`/`Mutex`/`std.sync`（由 `runtime/native/native_sched_custom.lin` 绑定）：

| # | C ABI 符号 | C 签名与契约语义 |
|---:|---|---|
| 1 | `lin_pal_thread_spawn` | `int64_t lin_pal_thread_spawn(void (*entry)(void*), void* arg, size_t stack_bytes)` — 创建执行 `entry(arg)` 的 OS 线程；返回正句柄（`>= 1`）或负错误码 |
| 2 | `lin_pal_thread_join` | `int32_t lin_pal_thread_join(int64_t handle)` — 阻塞等待线程退出并释放句柄；成功返回 `0` |
| 3 | `lin_pal_cpu_count` | `int32_t lin_pal_cpu_count(void)` — 返回在线逻辑 CPU 数（`>= 1`）供调度器 sizing |
| 4 | `lin_pal_futex_wait` | `int32_t lin_pal_futex_wait(const int64_t* addr, int64_t expected, int64_t timeout_ns)` — 原子比较 `*addr == expected` 后休眠至唤醒或超时（`<0` 无限、`0` 轮询、`>0` 纳秒） |
| 5 | `lin_pal_futex_wake` | `int32_t lin_pal_futex_wake(const int64_t* addr, int32_t count)` — 唤醒等待 `addr` 的至多 `count` 个线程（`<= 0` 唤醒全部）；返回唤醒数或负错误码 |
| 6 | `lin_pal_tls_get` | `void* lin_pal_tls_get(uint32_t slot)` — 读取当前线程 TLS 槽 `slot`（`0..63`，初始 `NULL`） |
| 7 | `lin_pal_tls_set` | `void lin_pal_tls_set(uint32_t slot, void* val)` — 写入当前线程 TLS 槽 `slot` |

参考实现见 `runtime/pal/lin_pal_posix_stub.c`（加 `-DLIN_PAL_ENABLE_THREADS` 编译并链接 `-lpthread`）。

### 3.4 `*-custom` 可选 Tier 1 网络 PAL 契约（10 个 C ABI 符号，按需启用）

通过 `-P pal_net=true` 可按需点亮 `BuildTarget.HAS_NET == true`，**不强依赖 `pal_threads` 或 `pal_fs`**（单线程下即可运行 TCP/UDP 回环、`std.tls`、`std.http` 服务端与 Keep-Alive 客户端；同时开启 `pal_fs=true` 时 `TcpStream.SendFile` 复用 `lin_pal_fs_{open,read,close}`）。全部端点统一使用固定 20B 可移植 `lin_pal_addr { uint8_t family; uint8_t pad; uint16_t port_be; uint8_t ip[16]; }` 与 16B `lin_pal_poll_item`，`WriteVectored`/`SpliceTo`/`SendToBatch`/`RecvFromBatch` 均在纯 Lin 侧复用基础收发，零额外 C 符号：

| # | C ABI 符号 | C 签名与契约语义 |
|---:|---|---|
| 1 | `lin_pal_net_open` | `int64_t lin_pal_net_open(uint32_t proto_flags)` — 创建 TCP/UDP IPv4/IPv6 套接字；返回非负句柄或负错误码 |
| 2 | `lin_pal_net_bind_listen` | `int32_t lin_pal_net_bind_listen(int64_t sock, const lin_pal_addr* addr, int32_t backlog)` — 绑定并按 `backlog >= 0` 开启监听（`<0` 仅 bind） |
| 3 | `lin_pal_net_accept` | `int64_t lin_pal_net_accept(int64_t listener, lin_pal_addr* out_peer, int64_t timeout_ns)` — 接受连接（`<0` 非阻塞、`0` 无限、`>0` 超时 ns） |
| 4 | `lin_pal_net_connect` | `int32_t lin_pal_net_connect(int64_t sock, const lin_pal_addr* addr, int64_t timeout_ns)` — 发起连接（支持超时） |
| 5 | `lin_pal_net_recv` | `int64_t lin_pal_net_recv(int64_t sock, uint8_t* dst, size_t cap, lin_pal_addr* out_from, int64_t timeout_ns)` — 统一 TCP `recv` / UDP `recvfrom` |
| 6 | `lin_pal_net_send` | `int64_t lin_pal_net_send(int64_t sock, const uint8_t* src, size_t len, const lin_pal_addr* to, int64_t timeout_ns)` — 统一 TCP `send` / UDP `sendto` |
| 7 | `lin_pal_net_setopt` | `int32_t lin_pal_net_setopt(int64_t sock, uint32_t opt, int64_t val)` — 配置 `NODELAY`/`KEEPALIVE`/`REUSEADDR`/`V6ONLY` 或 `SHUTDOWN_{READ,WRITE,BOTH}` |
| 8 | `lin_pal_net_getaddr` | `int32_t lin_pal_net_getaddr(int64_t sock, int32_t peer, lin_pal_addr* out_addr)` — 查询本端（`peer=0`）或对端（`peer!=0`）地址 |
| 9 | `lin_pal_net_close` | `int32_t lin_pal_net_close(int64_t sock)` — 关闭套接字句柄 |
| 10 | `lin_pal_net_poll` | `int32_t lin_pal_net_poll(lin_pal_poll_item* items, size_t count, int64_t timeout_ns)` — 批量就绪轮询（`<0` 无限、`0` 立即、`>0` 超时 ns） |

### 3.5 `*-custom` 外部 C ABI PAL 全表汇总（全满配 **47 符号**）

| 域 | Opt-in 开关 | 宏门控（`lin_pal_posix_stub.c`） | 符号数 |
|---|---|---|---:|
| **Tier 0（必选核心 + 2 可选）** | 默认常开 | 无 | **10** |
| **Tier 1 FS** | `-P pal_fs=true` | `-DLIN_PAL_ENABLE_FS` | **11** |
| **Tier 1 PROCESS** | `-P pal_process=true` | `-DLIN_PAL_ENABLE_PROCESS` | **9** |
| **Tier 1 THREADS** | `-P pal_threads=true` | `-DLIN_PAL_ENABLE_THREADS` | **7** |
| **Tier 1 NET** | `-P pal_net=true` | `-DLIN_PAL_ENABLE_NET` | **10** |
| **合计（全满配）** | 4 域按需正交组合 | 可任意独立或全开 | **47** |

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

自研操作系统通常不具备完整 POSIX/glibc 与标准动态链接器。推荐集成形态为**静态库（`--static` `.a`）+ 外部 C 实现 10 个 Tier 0 `lin_pal_*` 符号**（`--target x86_64-custom` / `aarch64-custom` 默认内置单线程 GC 与非 `PT_TLS` 降级，免改编译器）；4 个 Tier 1 域（`pal_fs` / `pal_process` / `pal_threads` / `pal_net`）均可按需独立或组合开启（全满配 47 符号）：

```sh
# 1a. Tier 0 纯内存静态库（默认：严格 <=10 个 lin_pal_* 符号）
lin build --target x86_64-custom --static app/ -o libapp.a
nm -u libapp.a | grep -vE 'lin_pal_(alloc_pages|free_pages|write|exit|abort|clock_ns|random_bytes|stack_bounds|yield|sleep_ns)$'
cc -std=c11 -Wall -Wextra -Werror -Iruntime/pal os_entry.c runtime/pal/lin_pal_posix_stub.c libapp.a -o my_os_app

# 1b. 按需启用单域（示例：FS / Process / Threads / Net 均可独立开启）
lin build --target x86_64-custom --static -P pal_fs=true fs_app/ -o libfs_app.a
lin build --target x86_64-custom --static -P pal_process=true proc_app/ -o libproc_app.a
lin build --target x86_64-custom --static -P pal_threads=true th_app/ -o libth_app.a
lin build --target x86_64-custom --static -P pal_net=true net_app/ -o libnet_app.a

# 1c. 满配 4 域全开（严格 <=47 个 lin_pal_* 符号，0 PT_TLS）
lin build --target x86_64-custom --static -P pal_fs=true -P pal_process=true -P pal_threads=true -P pal_net=true full_app/ -o libfull_app.a
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_FS -DLIN_PAL_ENABLE_PROCESS -DLIN_PAL_ENABLE_THREADS -DLIN_PAL_ENABLE_NET -Iruntime/pal os_entry.c runtime/pal/lin_pal_posix_stub.c libfull_app.a -lpthread -o my_os_full_app
```

验证参考桩 `runtime/pal/lin_pal_posix_stub.c` 可直接用宿主机 C 编译器全组合语法校验（Tier 0 / 各单域 / 4 域全开）：

```sh
cc -std=c11 -Wall -Wextra -Werror -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier0.o
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_FS -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier1_fs.o
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_PROCESS -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier1_proc.o
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_THREADS -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier1_threads.o
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_NET -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_tier1_net.o
cc -std=c11 -Wall -Wextra -Werror -DLIN_PAL_ENABLE_FS -DLIN_PAL_ENABLE_PROCESS -DLIN_PAL_ENABLE_THREADS -DLIN_PAL_ENABLE_NET -c runtime/pal/lin_pal_posix_stub.c -o /tmp/lin_pal_all4.o
```

---

## 6. `x86_64-custom --static` `.a` (`ET_REL`) 静态加载与重定位契约

自研 OS 的静态链接器或内核/用户态加载器在链接 `lin build --target x86_64-custom --static` 产出的 `.a` 文件时，可依赖以下经测试锁定的稳定二进制契约（实现见 [`compiler/backend/linker/linker_static.lin`](../compiler/backend/linker/linker_static.lin)）：

- **归档与 ELF64 对象头**：
  - 标准 **GNU `ar`** 归档（魔数 `!<arch>\n`、`/\n` 全局符号表 + 单个确定性 ELF64 目标成员，无时间戳/随机 UUID）。
  - 成员为 `ELFCLASS64` / `ELFDATA2LSB` / **`ET_REL`**（`e_type = 1`）/ **`EM_X86_64`**（`e_machine = 62`），`e_phoff = 0`、`e_entry = 0`，严格 **0 `PT_TLS`** 且 **不含 `.tdata` / `.tbss` 节**（`@ThreadLocal` 通过全局静态槽或 `lin_pal_tls_{get,set}` 承载）。
- **固定 11 节布局**：

| 序号 | 节名 | 类型 / 标志 | 对齐 | 说明 |
|---:|---|---|---:|---|
| 0 | *(NULL)* | `SHT_NULL` | 0 | 标准空节头 |
| 1 | `.text` | `SHT_PROGBITS` (`AX`) | 32 | 代码段（段内函数调用/跳转已预打 PC 相对补丁） |
| 2 | `.rodata` | `SHT_PROGBITS` (`A`) | 8 | 只读常量与字符串字面量 |
| 3 | `.data` | `SHT_PROGBITS` (`WA`) | 8 | 可写全局、元数据及外部符号间接指针槽 `__imp_<sym>` |
| 4 | `.symtab` | `SHT_SYMTAB` | 8 | 符号表（`entsize = 24`；`[0]` undef、`[1..3]` 节符号、随后导出函数与 `SHN_UNDEF` 外部 PAL 符号） |
| 5 | `.strtab` | `SHT_STRTAB` | 1 | 符号名字符串表 |
| 6 | `.shstrtab` | `SHT_STRTAB` | 1 | 节名字符串表（`e_shstrndx = 6`） |
| 7 | `.rela.text` | `SHT_RELA` | 8 | `.text` 重定位表（`entsize = 24`） |
| 8 | `.rela.rodata` | `SHT_RELA` | 8 | `.rodata` 重定位表（默认 0 字节，PIE 安全） |
| 9 | `.rela.data` | `SHT_RELA` | 8 | `.data` 重定位表（含所有 `__imp_<sym>` 槽绑定） |
| 10 | `.note.GNU-stack` | `SHT_PROGBITS`（flags `0`） | 1 | 标记不可执行栈（NX） |

- **导出入口与生命周期时序**：
  - `void lin_rt_init(void)`：幂等初始化运行时、GC 与用户全局/TLS 初始值；
  - `void lin_rt_shutdown(void)`：收尾并释放 GC/运行时资源；
  - `int64_t lin_main(void)`（程序定义了 `Main()` 时导出）：C 可调用入口包装（建立栈底哨兵 `RBP = 0` 供精确 GC 栈扫描；若宿主未提前调用 `lin_rt_init`，`lin_main` 自动成对执行 `lin_rt_init` / `lin_rt_shutdown`）；
  - 用户 `@Export` 函数按 `STB_GLOBAL`（`@Weak` 为 `STB_WEAK`）导出。
- **外部符号导入与重定位白名单（0 硬编码绝对地址）**：
  - 所有外部 PAL 符号（`SHN_UNDEF`）统一在 `.data` 生成 8 字节 `__imp_<sym>` 槽，并在 `.rela.data` 以 `R_X86_64_64` 指向对应 `SHN_UNDEF` 符号，`.text` 通过 RIP 相对寻址间接调用。
  - 全对象所有 `.rela.*` 条目严格落在 **2 种重定位白名单** 内：**`R_X86_64_64` (`1`)** 与 **`R_X86_64_PC32` (`2`)**，**0 硬编码绝对虚拟地址**、**0 TLS / GOT / PLT 专用重定位**，可直接被 `ld.lld`、GNU `ld` 或自研极简 ELF64 静态链接器无痛加载。
