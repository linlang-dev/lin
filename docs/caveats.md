# Lin 已知边界与低概率取舍（Caveats）

本文件记录当前实现中**有意保留的已知边界、平台宿主限制与低概率工程取舍**（暂不立即重构，但需防遗忘）。

- 与其他活文档的分工：[spec.md](spec.md) 记 **What**（权威语言规则），[decisions.md](decisions.md) 记 **Why**（核心设计决策与否决方案），本文件记 **已知边界 / 延后加固项**。
- **收录原则**：仅记录真实存在的边界条件、非显而易见的平台差异或延后处理的低概率风险；**已修复的条目直接删除**，不保留历史流水账，每条控制在 1 行内。

| 模块 / 位置 | 现象与边界 | 原因 / 当前取舍 | 后续处理时机 |
| --- | --- | --- | --- |
| `std.process`（`process_unix.lin`） | 使用 `Command.Env` 时，`fork()` 后子进程仍调用 `setenv`（内部会分配堆内存），多线程下存在极低概率 `malloc` 锁死锁风险 | 跨 Linux `no_libc` 与 macOS（需 `_NSGetEnviron()`）在 `fork()` 前构造完整 `envp` 复杂度较高；`ffi.ToCString` 已提前至 `fork()` 前 | 后续改为 `fork()` 前构造 `envp` + `execve` |
| `std.process`（`process_unix.lin`） | `ResolveProgram` 按 `fs.Exists && !fs.IsDirectory` 搜索 `PATH`，未检查 `X_OK` 执行位 | 避免为单一函数在 `native_linux_sys.lin` 新增 `access` syscall 导出 | `native_linux_sys.lin` 补齐 `access` 后接入 |
| `std.process`（`process_windows.lin`） | `BuildWinEnvBlock` 合并环境变量时对非 ASCII 键名不做大小写折叠 | 99.9% 环境变量名为 ASCII；隐藏盘符项（`=C:=...`）已原样保留 | 有非 ASCII 环境变量覆写需求时改用 Win32 `CompareStringOrdinal` |
| `std.fs`（`fs.lin`） | `ReadText` / `Remove` / `Rename` 通过 `Exists` 预检，无读权限文件（`EACCES`）会被归类为 `IoErrorKind.NotFound`，且 `ReadText` 打开文件两次 | `runtime/platform.lin` 尚未统一暴露 `errno` / `GetLastError` → `IoErrorKind` 映射 | 运行时补齐错误码映射后统一消除 |
| `std.fs`（`fs_wasi.lin`） | 在 **Windows** 上通过 Node.js `node:wasi`（`uvwasi`）运行 `ListEntries` 时，`fd_readdir` 返回 `ENOSYS (52)` | `uvwasi` Windows 宿主未实现 `fd_readdir`；CI 的 WASI 测试运行在 Linux 上正常，不提供虚假桩 | 随上游 `uvwasi` / 切换 WASI 宿主（如 `wasmtime`）自然消除 |
| `std.os`（`Stdin.Read`） | 底层复用 `PlatReadStdinExact`，`Stdin.Read(buf, max)` 会阻塞直到凑满 `max` 字节或 EOF | 交互式逐行读取应使用 `os.ReadStdinLine()`；流式全量读取用 `io.ReadAll` 不受影响 | 后续 `runtime` 补齐单次 `read` 导出后切换 |
| `compiler/ir`（`F64.Cmp`） | 浮点 `NaN` 比较返回 `Ordering.Equal`（未采用 IEEE-754 `totalOrder`） | 与当前 `List.Sort` 行为保持一致 | 若规范明确 `Ord` 需全序，再补充 `totalOrder` 语义 |
| `compiler/ir`（`LowerFieldCall`） | 查不到 `FuncMeta` 且非内置 Trait 方法时末尾仍保留历史 `ConstNull` 兜底 | `sem` 已拦截未知方法；未贸然改为 ICE 以防误伤未审计的旧内置调用 | 确认所有内置调用均显式降级后改为编译期报错 |
