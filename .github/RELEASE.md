# Lin 发布操作手册（AI / 维护者执行规范）

本文件是 Lin 仓库的**唯一发版执行规范**。任何 AI 助手或维护者在执行预发布、正式发布、补发或 Stage0 刷新时，必须严格按本手册分步执行，**不得跳步、不得自造流程、不得越过 `STOP` 检查点**。

---

## 一、硬红线（严禁违反）

1. **未获用户明确确认，严禁执行任何外部不可逆操作**：包括 `git push`、`git push origin <tag>`、点击/调用发布 Draft Release、向插件市场推送、或运行 `just bump-stage0 publish`。
   - **轨道 A（预发布 `beta` / `rc`）单次授权例外**：当用户已明确下达预发布指令（如“发 `0.22.0-beta.x`”）且目标版本号明确时，视为已授权连续执行 A1–A6（含推送 `main`/tag、补齐双语说明并发布 Pre-release、等待 `pages-on-release.yml` → `pages.yml` 部署与产物抽测），**中途不再反复停顿确认**；仅在门禁/CI/校验失败或版本号存在歧义时停下汇报。
   - **轨道 B / C / D（正式发布、维护分支补丁、Stage0 刷新）**：仍严格保留全部 `STOP` 检查点，推送与 Publish 前必须逐项确认。
2. **Tag 不可变铁律**：严禁删除或 force-push 覆盖任何已推送的 `[0-9]*.[0-9]*` tag（含 `beta` / `rc`）。发现问题一律递增版本号重发（`beta.2` / `rc.2` / `0.x.1`）。
3. **禁止手工改版本号**：统一使用 `just release-prep`、`just release-post`、`just release-check` 管理版本号。所有版本号与 Git tag 严格遵循 SemVer 2.0.0 且**不带 `v` 前缀**（如 `0.22.0-beta.1`、`0.22.0-rc.1`、`0.22.0`、`0.22.1`）。
4. **零 404 窗口铁律**：**严禁在正式 Draft Release 尚未点击 Publish 之前修改 `site/site.js` 的 `release` 常量**（该文件只在 Publish 完成后的 `just release-post <next-dev> <ver>` 阶段更新）。
5. **预发布隔离铁律**：**严禁把含 `-` 的预发布版本号写入 `editors/vscode/package.json` 或 `site/site.js`**，也严禁向 VS Code Marketplace / Open VSX 推送预发布 `.vsix`。

---

## 二、发布轨道判定

在开始前先向用户确认本次属于哪条轨道，并明确目标版本号 `<VER>` 与下一开发版本号 `<NEXT_DEV>`：

| 轨道 | 版本格式示例 | 适用场景 | 影响 `latest` | 触发 `pages.yml` | 触发 `publish-vscode.yml` | 更新 `site/site.js` |
| --- | --- | --- | :---: | :---: | :---: | :---: |
| **A：预发布** | `0.22.0-beta.1`（`main`）<br>`0.22.0-rc.1`（`release/0.22`） | `beta`：公测预览；`rc`：拉出 `release/X.Y` 冻结候选与观察窗口收敛 | 否 | **是（同步预发布徽章、下载通道与文档/规范下拉）** | 否（自动跳过） | 否（保留稳定版 `release` 常量） |
| **B：正式发布** | `0.22.0`（`release/0.22`）<br>`0.22.1`（`release/0.22`） | 从 `release/X.Y` 切出 GA 正式版或最新稳定线修补版 | 是 | 是（`pages-on-release.yml` 转发至 `main`） | 是（SHA-256 校验） | 是（Publish 后在 `main` 更新） |
| **C：历史维护分支补丁** | `0.21.4`（`release/0.21`） | 为上一稳定线回填关键/安全修复 | **否（`--latest=false`）** | 是（刷新旧线文档菜单，`ref: main`） | 否（自动跳过，仅最高稳定版发布） | **否（严禁回退 `main`）** |
| **D：Stage0 快照** | `stage0-YYYYMMDD-<sha>` | 刷新自举基线（与编译器发版解耦） | — | — | — | — |

**涉及的版本文件单一真相源**：
- 每次发版都会更新：`compiler/lin.toml`（`version`）、`compiler/manifest/workspace.lin`（`LIN_VERSION`）
- 仅正式版 `release-prep` 更新：`editors/vscode/package.json`（`version`）
- 仅正式版 Publish 后 `release-post` 更新：`site/site.js`（`release`）
- 独立仓库 `linlang-dev/bootstrap`：`justfile`（`bootstrap_ver` + 7 平台 SHA-256）

---

## 三、轨道 A：预发布标准流程（如 `0.22.0-beta.1`）

### A1. 前置门禁检查
- 确认工作区干净（`git status -s` 为空），当前分支为最新 `main`。
- 确认 `main` 最新 commit 的 GitHub Actions CI 全绿（含 `ubuntu-latest`、`windows-latest`、`windows-11-arm`；`macos.yml` 为每日 Nightly / `workflow_dispatch` 非阻断巡检）。
- 运行跨平台验证并确认退出码为 `0`（0 失败、0 跳过）：
  - **`rc` 候选版（或跨平台/后端大改后的首个 `beta`）**：必须运行完整全量验证：
    ```bash
    just test-all
    ```
  - **连续同日 `beta.x` 小步修补**：在近期已跑通全量 `just test-all` 的前提下，可运行全量 `just check` + `just test-all` 中受影响的 Tier，并在 Release Notes 中如实注明验证范围。
- 核对 `docs/roadmap.md`、`docs/caveats.md` 与本次重点试用特性说明。

### A2. 切版本 + 打 Tag + 推进开发分支
根据预发布类型分为 **`beta`（仍在 `main` 推进）** 与 **`rc`（拉出 `release/X.Y` 发布分支并功能冻结）** 两条路径：

#### 路径 A2-1：`beta.x`（直接在 `main` 打 Tag 后切回 `X.Y.0-dev`）
> 说明：预发布打完 tag 后立刻在 `main` 上切回 `0.x.0-dev`，避免等待 CI 期间 `main` 短暂把开发版文档标签显示为 `-beta.1`；tag 仍精确指向 `<VER>` 提交。

```bash
just release-prep <VER>          # 如 0.22.0-beta.1（仅改 compiler/lin.toml 与 workspace.lin）
just release-check <VER>         # 必须返回 OK [prerelease <VER>]
git add compiler/lin.toml compiler/manifest/workspace.lin
git commit -m "chore(release): 发布 <VER>"
git tag <VER>

just release-post <NEXT_DEV>     # 如 0.22.0-dev（不传第二个参数，不动 site/site.js）
just release-check               # 必须返回 OK [dev (<NEXT_DEV>)]
git add compiler/lin.toml compiler/manifest/workspace.lin
git commit -m "chore(release): 进入 <NEXT_DEV>"
```

#### 路径 A2-2：`rc.1` 及后续 `rc.x`（从 `main` 拉出 `release/X.Y` 冻结分支）
> 说明：切出首个 `rc.1` 时从 `main` 分叉出 `release/X.Y`（如 `release/0.22`），此后 `main` 立即 bump 到 `X.(Y+1).0-dev` 恢复新特性开发，`release/X.Y` 进入功能冻结与 RC 观察窗口。

1. **创建 `release/X.Y` 并发布 `X.Y.0-rc.1`**（tag 切在 `release/X.Y` 上）：
   ```bash
   git checkout -b release/0.22 main
   just release-prep 0.22.0-rc.1    # 仅改 compiler/lin.toml 与 workspace.lin
   just release-check 0.22.0-rc.1   # 必须返回 OK [prerelease 0.22.0-rc.1]
   git add compiler/lin.toml compiler/manifest/workspace.lin
   git commit -m "chore(release): 发布 0.22.0-rc.1"
   git tag 0.22.0-rc.1
   ```
2. **立即将 `main` bump 至 `X.(Y+1).0-dev`**（不传第二个参数，不动 `site/site.js`）：
   ```bash
   git checkout main
   just release-post 0.23.0-dev
   just release-check               # 必须返回 OK [dev (0.23.0-dev)]
   git add compiler/lin.toml compiler/manifest/workspace.lin
   git commit -m "chore(release): 开启 0.23.0-dev 开发周期"
   ```
3. **RC 观察窗口与修复纪律（`main`-first + bugfix-only `cherry-pick`）**：
   - `release/X.Y` 处于**严格功能冻结**，仅允许合入阻塞性 bugfix、性能回归修复与文档勘误，**严禁合入新特性**；
   - 所有修复必须**先合入 `main`** 并通过 `just check` / `main` CI，再 `git cherry-pick -x <commit>` 到 `release/X.Y`（仅当 `main` 已重构删除对应路径时允许直接在 `release/X.Y` 修复并说明）；
   - `ci.yml` 已配置 `push: branches: [main, "release/*"]`，`release/X.Y` 享受与 `main` 同等的全平台 CI（含 `ubuntu-latest` `--race` + Mach-O 交叉检查、`windows-latest`、`windows-11-arm`）；
   - 如需发布 `0.22.0-rc.2`，在 `release/0.22` 完成修复与全量验证后，重复 `just release-prep 0.22.0-rc.2` → commit → `git tag 0.22.0-rc.2`。

### A3. 推送分支与 Tag（单次授权后连续执行）
> 若用户已明确指示发布本次预发布版本，则直接执行以下推送并继续 A4–A6；若仅为演练或用户未授权发布，则停在此处汇报 `git log -n 3 --oneline`、`git show <VER> --stat` 与 `just test-all` 结果后再推送。

```bash
# beta.x：
git push origin main
git push origin <VER>

# rc.1 / rc.x（推送发布分支、tag，以及已切至 X.(Y+1).0-dev 的 main）：
git push origin release/0.22
git push origin <VER>
git push origin main
```

### A4. 监控 Release CI
监控 `release.yml` 运行结果，确认全部成功：
- `preflight` 校验 `<VER>` 一致且输出 `is_prerelease=true`；
- 7 平台编译器（`aarch64-macos` 默认使用 Ubuntu 产出的确定性 `macos-cross` 交叉产物；如需云端真机构建，可在 `workflow_dispatch` 手动开启 `with_macos=true`）、`.vsix`、`lin-docs-<VER>.tar.gz`、`SHA256SUMS.txt` 齐全；
- `actions/attest-build-provenance@v4` 完成 SLSA 构建来源证明签发；
- 已创建 **Draft + Pre-release**。

### A5. 补齐预发布说明、发布 Pre-release 并校验副作用
- 按 [.github/prerelease-notes-template.md](prerelease-notes-template.md) 整理中英双语说明（含测试重点、已知限制、正确管道命令 `curl -fsSL https://linlang-dev.github.io/lin/install.sh | LIN_VERSION=<VER> sh` 及 macOS 真机/交叉构建真实状态）。
- **确认 Draft 勾选了 `Pre-release` 且 `make_latest=false`**，直接通过 `gh api --method PATCH`（或页面 **Publish release**）发布；用户未事先授权发布时再停下等待审核。
- 验证副作用：`latest` 未被改变、`publish-vscode.yml` 已被跳过、`pages-on-release.yml` 成功并自动在 `main` 上转发触发 `pages.yml`（更新 `site/releases.json` 与 API 文档/语言规范的预发布版本下拉项，官网默认安装命令仍指向稳定版）。

### A6. 发布后抽测
```bash
lin toolchain install <VER>
gh attestation verify lin-<VER>-linux-x86_64.tar.gz --repo linlang-dev/lin
```

---

## 四、轨道 B：正式发布标准流程（如 `0.22.0` / `0.22.1`，从 `release/X.Y` 切出）

### B1. 冻结与 RC 收敛前置门禁
- 确认当前处于目标发布分支 **`release/X.Y`**（如 `release/0.22`）且工作区干净。
- 确认 **RC 观察窗口收敛门槛已达标**：
  - 前置 `rc.x` 经过完整观察窗口（关键场景、外部试用与跨平台抽测无未解决 P0/P1 阻塞缺陷）；
  - `release/X.Y` 最新 commit 的 GitHub Actions CI 全绿（含 `ubuntu-latest` 全量 + `--race` + Mach-O 交叉验证、`windows-latest`、`windows-11-arm`；如有近期 `macos.yml` Nightly 或本地 M6 真机复核，确认 Darwin 真机检查通过）。
- 确认文档与生态已同步收口（如在 `main` 补充则须已 `cherry-pick` 至 `release/X.Y`）：
  - `docs/spec.md` 与 `docs/spec.en.md`
  - `docs/roadmap.md` 与 `docs/caveats.md`
  - `editors/vscode/CHANGELOG.md`
  - `site/`（Playground 示例、Guide 说明，同步到 `main`）
- 在 `release/X.Y` 运行全量验证并确认退出码为 `0`（0 失败、0 跳过）：
  ```bash
  just test-all
  ```

### B2. 在 `release/X.Y` 切版本并打 Tag（此时不动 `site/site.js`）
```bash
git checkout release/0.22
just release-prep 0.22.0         # 更新 compiler/lin.toml、workspace.lin、editors/vscode/package.json
just release-check 0.22.0        # 必须返回 OK [stable 0.22.0]（确认 site/site.js 仍在旧稳定版）
git add compiler/lin.toml compiler/manifest/workspace.lin editors/vscode/package.json
git commit -m "chore(release): 发布 0.22.0"
git tag 0.22.0                   # 无 v 前缀，精确切在 release/0.22 上
```

### B3. `STOP` — 请求用户确认推送
向用户汇报变更文件、`just test-all` 结果与 macOS 构建方式（交叉 / `with_macos` 真机）。得到明确同意后再执行：
```bash
git push origin release/0.22
git push origin 0.22.0
```

### B4. 监控 Release CI
监控 `release.yml` 运行结果，确认全部产物与 Attestation 就绪，并生成 **Draft Release**（未勾选 `Pre-release`）。  
此时：**插件市场尚未发布、官网下载按钮仍指向旧稳定版（零 404 窗口）**。

### B5. `STOP` — 准备双语 Release Notes 并请用户审核 Publish
- 严格按 [.github/release-notes-template.md](release-notes-template.md) 编写完整中英双语说明、产物表、Attestation 校验命令与 Compare 链接。
- 向用户提交 Draft Release 链接与说明草稿，**等待用户审核并点击 Publish release**。
- Publish 后自动触发（须盯到全部变绿）：
  1. GitHub 将 `<VER>` 设为 `Latest`；
  2. `.github/workflows/pages-on-release.yml` 自动在 `main` 上转发触发 `.github/workflows/pages.yml`（满足 `github-pages` 环境分支保护规则并防止回滚官网），拉取 `lin-docs-<VER>.tar.gz` 与 Spec 快照更新文档菜单；
  3. `.github/workflows/publish-vscode.yml` 校验 `SHA256SUMS.txt` 后发布 `lin-<VER>-vscode.vsix` 到 VS Code Marketplace 与 Open VSX。

### B6. 发版后收尾（在 `main` 更新官网首页下载并维持 `X.(Y+1).0-dev`）
确认 Release 已正式上线且产物可访问后，切回 **`main`**（`main` 通常已于 `rc.1` 时 bump 为 `X.(Y+1).0-dev`）：
```bash
git checkout main
just release-post 0.23.0-dev 0.22.0   # 同步更新 site/site.js 为 0.22.0，并确保 main 处于 0.23.0-dev
just release-check                    # 必须返回 OK [dev (0.23.0-dev)]
git add compiler/lin.toml compiler/manifest/workspace.lin site/site.js
git commit -m "chore(release): 更新官网至 0.22.0 并进入 0.23.0-dev"
```
**`STOP` — 请求用户确认推送** `git push origin main`，推送后确认 `pages.yml` 部署成功且官网首页下载链接已切到 `0.22.0`。（注：`release/0.22` 分支保持已发布状态；后续如出 `0.22.1` 修补版，直接在 `release/0.22` 按 `main`-first `cherry-pick` 后走 B1–B6 即可。）

### B7. 发布后抽测
- 验证 `install.sh` / `install.ps1` / `lin self update` 解析到 `<VER>`；
- 验证官网下载链接返回 HTTP 200；
- 验证 `gh attestation verify lin-<VER>-linux-x86_64.tar.gz --repo linlang-dev/lin` 通过。

---

## 五、轨道 C：历史维护分支补丁（Backport，如 `0.21.4`）

### 支持窗口与分支策略
- **支持窗口**（与 `pages.yml` 文档菜单对齐）：
  - `main`（`0.(N+1).0-dev`）：唯一新特性开发主干；
  - 最新稳定线（`0.N.x`）：全面维护；
  - 上一稳定线（`0.(N-1).x`）：仅按需修复严重缺陷与安全问题；
  - 更早版本（`<= 0.(N-2).x`）：EOL，不再出补丁。
- **按需建分支（Lazy Branching）**：若对应 `release/X.Y` 已在 `rc.1` 阶段创建则直接复用；仅当历史稳定线尚未建立分支且确需出补丁时，再从旧 tag 拉分支：
  ```bash
  git checkout -b release/0.21 0.21.3
  ```
- **Upstream First**：缺陷修复必须**先合入 `main` 并通过测试**，再 `git cherry-pick -x <commit>` 到 `release/0.21`（仅当 `main` 已移除相关路径时例外）。`ci.yml` 已监听 `release/*`，维护分支享受同等全平台 CI。

### 补丁发布步骤
1. 在 `release/0.21` 分支回填修复并跑通 `just test-all` 与 `release/0.21` CI。
2. 切版本并打 Tag：
   ```bash
   just release-prep 0.21.4
   just release-check 0.21.4
   git add compiler/lin.toml compiler/manifest/workspace.lin editors/vscode/package.json
   git commit -m "chore(release): 发布 0.21.4"
   git tag 0.21.4
   ```
3. **`STOP` — 请求用户确认推送** `git push origin release/0.21` 与 `git push origin 0.21.4`。
4. 监控 `release.yml` 完成构建（脚本会自动识别 `0.21.4` 低于当前最高稳定版并传入 `--latest=false`）。
5. **`STOP` — 审核 Draft Release 并提示用户取消勾选 `Set as the latest release`**，点击 **Publish release** 后：
   - `latest` 不受影响（用户不会从 `0.22.0` 降级）；
   - `publish-vscode.yml` 检测到低于最高稳定版，自动跳过插件市场发布；
   - `pages-on-release.yml` 自动在 `main` 上转发触发 `pages.yml`，把文档菜单里的 `0.21.3` 更新为 `0.21.4`，不会回滚官网或 Playground。
6. **严禁**把 `0.21.4` 写入 `main` 分支的 `site/site.js`。

---

## 六、轨道 D：Stage0 自举快照刷新（独立、按需）

编译器发版**不强制绑定** Stage0 升级。仅在需要让冷启动快照跟进新语法/性能/修复时单独执行：
1. 先在本地 dry-run 验证 7 平台产物与校验和（不上传、不改 `justfile`）。
2. **`STOP` — 请求用户确认后** 再执行发布至 `linlang-dev/bootstrap` 并更新 `justfile` 的 `bootstrap_ver` 与各平台 SHA-256。

---

## 七、故障处理与恢复指引

| 场景 | 正确处理方式 | 禁止动作 |
| --- | --- | --- |
| 已推送 tag 的 `release.yml` 因网络/Runner 抖动失败 | 直接在 Actions 重跑失败 job（`publish` 会按 API ID 识别已有 Draft 并安全更新/重建） | 禁止删除重推 tag |
| 已推送 tag 的代码存在真实缺陷 | 在 `main` 修复并验证后，**递增版本号**（`beta.2` / `rc.2` / `0.x.1`）重新走流程 | 禁止强推覆盖已推送 tag |
| `publish-vscode.yml` 因 Token 过期失败 | 更新 `VSCE_PAT` / `OVSX_TOKEN` 后运行 `gh workflow run publish-vscode.yml -f tag=<VER>` | 禁止手动拿未校验本地 `.vsix` 乱发 |
| macOS 云端构建策略 | `release.yml` 默认采用 Ubuntu 产出的确定性 `macos-cross`（本地 M6 已预检真机，保留 `workflow_dispatch` `with_macos=true` 按需触发真机） | 禁止在 Release Notes 中虚称未实际运行的“云端 macOS 真机已验证” |
| 官网下载按钮 404 | 检查 `site/site.js` 是否被提前改动；回退至上一个已 Publish 的稳定版本号 | — |
