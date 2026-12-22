# Lin 已知边界与低概率取舍（Caveats）

本文件记录当前实现中**有意保留的已知边界、平台宿主限制与低概率工程取舍**（暂不立即重构，但需防遗忘）。

- 与其他活文档的分工：[spec.md](spec.md) 记 **What**（权威语言规则），[decisions.md](decisions.md) 记 **Why**（核心设计决策与否决方案），本文件记 **已知边界 / 延后加固项**。
- **收录原则**：仅记录真实存在的边界条件、非显而易见的平台差异或延后处理的低概率风险；**已修复的条目直接删除**，不保留历史流水账，每条控制在 1 行内。

| 模块 / 位置 | 现象与边界 | 原因 / 当前取舍 | 后续处理时机 |
| --- | --- | --- | --- |
| `std.fs`（`fs_wasi.lin`） | 在 **Windows** 上通过 Node.js `node:wasi`（`uvwasi`）运行 `ListEntries` 时，`fd_readdir` 返回 `ENOSYS (52)` | `uvwasi` Windows 宿主未实现 `fd_readdir`；CI 的 WASI 测试运行在 Linux 上正常，不提供虚假桩 | 随上游 `uvwasi` / 切换 WASI 宿主（如 `wasmtime`）自然消除 |
| `compiler/ir`（`ir_layout.lin`） | 32 位目标（`wasm32`/`js`/`riscv32`/`thumbv7em`）下 `ISize`/`USize`/`CSize`/`CSSize` 已按 4 字节 `.I32`/`.U32` 建模，但裸指针 `*T`/引用 `^T`/`Slice`/`String` 在 IR 层暂仍按 8 字节存储 | 阶段性保持 4 个 32 位后端与 Pure Lin Runtime 统一 8B 指针槽 ABI；Phase 1 已收口标量大小类型与 `@ReprC` `CSize`/`CSSize` 偏移 | 随 `roadmap.md`「32 位目标原生指针与 `ISize`/`USize` 宽度布局收口」Phase 2 彻底收口为 4B 原生指针 |
