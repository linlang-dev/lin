# Lin 已知边界与低概率取舍（Caveats）

本文件记录当前实现中**有意保留的已知边界、平台宿主限制与低概率工程取舍**（暂不立即重构，但需防遗忘）。

- 与其他活文档的分工：[spec.md](spec.md) 记 **What**（权威语言规则），[decisions.md](decisions.md) 记 **Why**（核心设计决策与否决方案），本文件记 **已知边界 / 延后加固项**。
- **收录原则**：仅记录真实存在的边界条件、非显而易见的平台差异或延后处理的低概率风险；**已修复的条目直接删除**，不保留历史流水账，每条控制在 1 行内。

| 模块 / 位置 | 现象与边界 | 原因 / 当前取舍 | 后续处理时机 |
| --- | --- | --- | --- |
| `std.process`（`process_windows.lin`） | `BuildWinEnvBlock` 合并环境变量时对非 ASCII 键名不做大小写折叠 | 99.9% 环境变量名为 ASCII；隐藏盘符项（`=C:=...`）已原样保留 | 有非 ASCII 环境变量覆写需求时改用 Win32 `CompareStringOrdinal` |
| `std.fs`（`fs_wasi.lin`） | 在 **Windows** 上通过 Node.js `node:wasi`（`uvwasi`）运行 `ListEntries` 时，`fd_readdir` 返回 `ENOSYS (52)` | `uvwasi` Windows 宿主未实现 `fd_readdir`；CI 的 WASI 测试运行在 Linux 上正常，不提供虚假桩 | 随上游 `uvwasi` / 切换 WASI 宿主（如 `wasmtime`）自然消除 |
| `compiler/ir`（`F64.Cmp`） | 浮点 `NaN` 比较返回 `Ordering.Equal`（未采用 IEEE-754 `totalOrder`） | 与当前 `List.Sort` 行为保持一致 | 若规范明确 `Ord` 需全序，再补充 `totalOrder` 语义 |
