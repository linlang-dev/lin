set windows-shell := ["powershell.exe", "-NoLogo", "-Command"]

lin_org := "linlang-dev"
bootstrap_repo := "bootstrap"
bootstrap_ver := "stage0-20270102-de7c255"
bootstrap_base_url := "https://github.com/" + lin_org + "/" + bootstrap_repo + "/releases/download/" + bootstrap_ver
bootstrap_sha_win_x64 := "b0f7a15201a548ab40614b1dd9e1f02fe4041927801409c2b0fbdcde7aeb7aab"
bootstrap_sha_win_arm64 := "c6f8f36182a64ea5c8fd9cc6d595aef7f0a95dcc52c10172a996263e4eaf1d4a"
bootstrap_sha_linux_x64 := "116afede94d1eb4a30078104ab521765b1463e468febd5946a8e448b277a383e"
bootstrap_sha_linux_arm64 := "956349096610fd73cddeb7f424739c5c0a32e2885db779bf7148efaf3dd57b42"
bootstrap_sha_linux_rv64 := "12e71694e97ec1a496bcaa199679ed979c7b5c65a13fad08823455d568b57638"
bootstrap_sha_linux_la64 := "b28a093ec00dab6ff68c7854f676d006475cd73f9bdf60cee2d35dc12e4c65ea"
bootstrap_sha_macos_arm64 := "1a08f4c1aa05b0e92d3971f6f781348289767062a71fc71c7d5f952c79a1ca50"

lin := if os() == "windows" { "./.lin/bin/lin.exe" } else { "./.lin/bin/lin" }
export LIN_TOOLCHAIN := "local"

default:
    @just --list

# 提交前终检与 CI 门禁：静态卫生检查 + 零外部工具链自举不动点校验（stage1 == stage2）+ stage2 全量测试
check: hygiene bootstrap

# 极速本地提交门禁：静态卫生 + 增量构建 + T0 快测（可追加定向包如 `just check-fast compiler/driver`；慢测按需设 `LIN_SLOW_TESTS=1`）
check-fast *extra="": hygiene build
    {{lin}} test tests core std compiler/syntax compiler/diag compiler/manifest compiler/ir {{extra}}

# 静态卫生门禁：禁止硬编码本机/worktree 绝对路径、非 PascalCase `@Extern` 标识符与冗余 `!BuildTarget.IS_BARE && BuildTarget.HAS_*` 门控
[windows]
hygiene:
    $ErrorActionPreference = 'Stop'; \
    $root = (Get-Location).Path.TrimEnd('\','/') + [System.IO.Path]::DirectorySeparatorChar; \
    $r1 = 'lin-wt[/\\]'; \
    $r2 = '/mnt/[a-z]/|/home/[a-zA-Z0-9_.-]+/|/Users/[a-zA-Z0-9_.-]+/|[A-Za-z]:[/\\](Lin|Users)[/\\]|[A-Za-z]:[/\\][^"'' ]*\.lin[/\\]bin[/\\]lin(\.exe)?'; \
    $rBare = '(!BuildTarget\.IS_BARE\s*&&\s*BuildTarget\.HAS_(FS|NET|PROCESS|THREADS)\b|BuildTarget\.HAS_(FS|NET|PROCESS|THREADS)\s*&&\s*!BuildTarget\.IS_BARE\b)'; \
    $allow = @('compiler/manifest/manifest_test.lin', 'std/path/path_test.lin'); \
    $bad = 0; $badExt = 0; $badBare = 0; \
    foreach ($dir in @('compiler', 'tests', 'core', 'std', 'runtime')) { \
        if (-not (Test-Path $dir)) { continue }; \
        $checkExt = ($dir -ne 'tests'); \
        $checkBare = ($dir -ne 'compiler'); \
        foreach ($f in (Get-ChildItem -Path $dir -Recurse -File -Filter '*.lin' | Sort-Object FullName)) { \
            $rel = $f.FullName.Substring($root.Length).Replace('\','/'); \
            $skipR2 = ($allow -contains $rel); \
            $lines = [System.IO.File]::ReadAllLines($f.FullName); \
            $inExt = $false; \
            for ($i = 0; $i -lt $lines.Length; $i++) { \
                $line = $lines[$i]; \
                if ([regex]::IsMatch($line, $r1) -or (-not $skipR2 -and [regex]::IsMatch($line, $r2))) { \
                    Write-Output ("$rel" + ':' + ($i + 1) + ':' + $line); \
                    $bad = 1 \
                }; \
                if ($checkBare -and $line -notmatch '^\s*//' -and [regex]::IsMatch($line, $rBare)) { \
                    Write-Output ("$rel" + ':' + ($i + 1) + ':' + $line); \
                    $badBare = 1 \
                }; \
                if ($checkExt -and $line -notmatch '^\s*//') { \
                    if ($line -match '@Extern\([^)]*\)\s+(?:(?:pub|unsafe)\s+)*fun\s+([A-Za-z_][A-Za-z0-9_]*)\s*[\(\[]') { \
                        $nm = $Matches[1]; $inExt = $false; \
                        if ($nm -cnotmatch '^[A-Z][A-Za-z0-9]*$') { Write-Output ("$rel" + ':' + ($i + 1) + ': ' + $nm); $badExt = 1 } \
                    } elseif ($line -match '^\s*@Extern\s*\(') { \
                        $inExt = $true \
                    } elseif ($inExt) { \
                        if ($line -match '\bfun\s+([A-Za-z_][A-Za-z0-9_]*)\s*[\(\[]') { \
                            $nm = $Matches[1]; $inExt = $false; \
                            if ($nm -cnotmatch '^[A-Z][A-Za-z0-9]*$') { Write-Output ("$rel" + ':' + ($i + 1) + ': ' + $nm); $badExt = 1 } \
                        } elseif ($line -match '^\s*(struct|enum|def|trait|import|let|var|const|\})') { \
                            $inExt = $false \
                        } \
                    } \
                } \
            } \
        } \
    }; \
    if ($bad -ne 0) { \
        Write-Output 'error: hardcoded local/worktree paths found; use TestLinExe() in compiler/cli/cli_test_helpers_test.lin for CLI E2E tests.'; \
        exit 1 \
    }; \
    if ($badExt -ne 0) { \
        Write-Output 'error: non-PascalCase @Extern Lin function names found; keep C ABI symbol in @Extern("...") and use PascalCase (^[A-Z][A-Za-z0-9]*$) for the Lin identifier.'; \
        exit 1 \
    }; \
    if ($badBare -ne 0) { \
        Write-Output 'error: redundant !BuildTarget.IS_BARE && BuildTarget.HAS_{FS,NET,PROCESS,THREADS} gate found; use the minimal BuildTarget.HAS_* capability bit alone (see docs/spec.md §11.3).'; \
        exit 1 \
    }; \
    Write-Output 'Hygiene OK (no hardcoded local paths; all @Extern names PascalCase; no redundant !IS_BARE && HAS_* gates)'

[unix]
hygiene:
    #!/usr/bin/env sh
    set -eu
    r1='lin-wt[/\\]'
    r2='/mnt/[a-z]/|/home/[a-zA-Z0-9_.-]+/|/Users/[a-zA-Z0-9_.-]+/|[A-Za-z]:[/\\](Lin|Users)[/\\]|[A-Za-z]:[/\\][^"'"'"' ]*\.lin[/\\]bin[/\\]lin(\.exe)?'
    bad=0
    hits="$(find compiler tests core std runtime -type f -name '*.lin' -exec grep -nE "$r1" {} + 2>/dev/null || true)"
    if [ -n "$hits" ]; then
        printf '%s\n' "$hits" >&2
        bad=1
    fi
    hits="$(find compiler tests core std runtime -type f -name '*.lin' ! -path 'compiler/manifest/manifest_test.lin' ! -path 'std/path/path_test.lin' -exec grep -nE "$r2" {} + 2>/dev/null || true)"
    if [ -n "$hits" ]; then
        printf '%s\n' "$hits" >&2
        bad=1
    fi
    if [ "$bad" -ne 0 ]; then
        echo "error: hardcoded local/worktree paths found; use TestLinExe() in compiler/cli/cli_test_helpers_test.lin for CLI E2E tests." >&2
        exit 1
    fi
    ext_bad=0
    LC_ALL=C find core std runtime compiler -type f -name '*.lin' -exec awk '
        FNR == 1 { in_ext = 0 }
        /^[[:space:]]*\/\// { next }
        {
            line = $0
            if (match(line, /@Extern\([^)]*\)[[:space:]]+((pub|unsafe)[[:space:]]+)*fun[[:space:]]+[A-Za-z_][A-Za-z0-9_]*[[:space:]]*[(\[]/)) {
                seg = substr(line, RSTART, RLENGTH)
                sub(/^.*fun[[:space:]]+/, "", seg)
                sub(/[[:space:]]*[(\[].*$/, "", seg)
                if (seg !~ /^[A-Z][A-Za-z0-9]*$/) {
                    printf "%s:%d: %s\n", FILENAME, FNR, seg > "/dev/stderr"
                    bad = 1
                }
                in_ext = 0
                next
            }
            if (line ~ /^[[:space:]]*@Extern[[:space:]]*\(/) {
                in_ext = 1
                next
            }
            if (in_ext) {
                if (match(line, /(^|[^A-Za-z0-9_])fun[[:space:]]+[A-Za-z_][A-Za-z0-9_]*[[:space:]]*[(\[]/)) {
                    seg = substr(line, RSTART, RLENGTH)
                    sub(/^.*fun[[:space:]]+/, "", seg)
                    sub(/[[:space:]]*[(\[].*$/, "", seg)
                    if (seg !~ /^[A-Z][A-Za-z0-9]*$/) {
                        printf "%s:%d: %s\n", FILENAME, FNR, seg > "/dev/stderr"
                        bad = 1
                    }
                    in_ext = 0
                } else if (line ~ /^[[:space:]]*(struct|enum|def|trait|import|let|var|const|[}])/) {
                    in_ext = 0
                }
            }
        }
        END { exit bad }
    ' {} + || ext_bad=1
    if [ "$ext_bad" -ne 0 ]; then
        echo "error: non-PascalCase @Extern Lin function names found; keep C ABI symbol in @Extern(\"...\") and use PascalCase (^[A-Z][A-Za-z0-9]*$) for the Lin identifier." >&2
        exit 1
    fi
    bare_bad=0
    LC_ALL=C find core std runtime tests -type f -name '*.lin' -exec awk '
        /^[[:space:]]*\/\// { next }
        /!BuildTarget\.IS_BARE[[:space:]]*&&[[:space:]]*BuildTarget\.HAS_(FS|NET|PROCESS|THREADS)([^A-Za-z0-9_]|$)|BuildTarget\.HAS_(FS|NET|PROCESS|THREADS)[[:space:]]*&&[[:space:]]*!BuildTarget\.IS_BARE([^A-Za-z0-9_]|$)/ {
            printf "%s:%d:%s\n", FILENAME, FNR, $0 > "/dev/stderr"
            bad = 1
        }
        END { exit bad }
    ' {} + || bare_bad=1
    if [ "$bare_bad" -ne 0 ]; then
        echo "error: redundant !BuildTarget.IS_BARE && BuildTarget.HAS_{FS,NET,PROCESS,THREADS} gate found; use the minimal BuildTarget.HAS_* capability bit alone (see docs/spec.md §11.3)." >&2
        exit 1
    fi
    echo "Hygiene OK (no hardcoded local paths; all @Extern names PascalCase; no redundant !IS_BARE && HAS_* gates)"

[windows]
_ensure-bin:
    @if (-not (Test-Path .lin\bin\lin.exe)) { just build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }

[unix]
_ensure-bin:
    @[ -x ./.lin/bin/lin ] || just build

# 清理历史残留的工作区临时目录 .lin/tmp（Windows 自动清除只读属性，如嵌套 .git 对象）
[windows]
clean-tmp:
    $ErrorActionPreference = 'Stop'; \
    if (Test-Path .lin\tmp) { \
        Get-ChildItem -Path .lin\tmp -Recurse -Force -ErrorAction SilentlyContinue | ForEach-Object { \
            if ($_.Attributes -band [IO.FileAttributes]::ReadOnly) { $_.Attributes = $_.Attributes -band (-bnot [IO.FileAttributes]::ReadOnly) } \
        }; \
        Remove-Item -Recurse -Force .lin\tmp \
    }

[unix]
clean-tmp:
    chmod -R u+w .lin/tmp 2>/dev/null || true
    rm -rf .lin/tmp

# 获取并校验用于冷启动的官方 stage0 原生编译器（缓存于 .lin/bootstrap/，支持 LIN_STAGE0 离线覆盖）
[windows]
stage0:
    $ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; \
    $ver = '{{bootstrap_ver}}'; $dir = ".lin\bootstrap\$ver"; $bin = "$dir\lin.exe"; \
    if ($env:LIN_STAGE0 -and (Test-Path $env:LIN_STAGE0)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null; Copy-Item $env:LIN_STAGE0 $bin -Force; exit 0 }; \
    if (Test-Path $bin) { exit 0 }; \
    New-Item -ItemType Directory -Force -Path $dir, .lin\tmp | Out-Null; \
    $isArm64 = ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString() -eq 'Arm64'); \
    $pkg = if ($isArm64) { "lin-$ver-windows-aarch64" } else { "lin-$ver-windows-x86_64" }; \
    $expected = if ($isArm64) { '{{bootstrap_sha_win_arm64}}' } else { '{{bootstrap_sha_win_x64}}' }; \
    $zip = ".lin\tmp\$pkg.zip"; $url = "{{bootstrap_base_url}}/$pkg.zip"; \
    Write-Output "Downloading stage0: $url"; \
    $proxy = if ($env:HTTPS_PROXY) { $env:HTTPS_PROXY } elseif ($env:https_proxy) { $env:https_proxy } elseif ($env:HTTP_PROXY) { $env:HTTP_PROXY } elseif ($env:http_proxy) { $env:http_proxy } else { '' }; \
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) { if ($proxy) { & curl.exe -fsSL -x $proxy -o $zip $url } else { & curl.exe -fsSL -o $zip $url }; if ($LASTEXITCODE -ne 0) { throw "stage0 download failed (exit $LASTEXITCODE)" } } elseif ($proxy) { Invoke-WebRequest -Uri $url -OutFile $zip -Proxy $proxy } else { Invoke-WebRequest -Uri $url -OutFile $zip }; \
    $sha = [System.Security.Cryptography.SHA256]::Create(); \
    $actual = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Resolve-Path $zip).Path))).Replace('-', '').ToLower(); \
    if ($actual -ne $expected) { Remove-Item $zip -Force -ErrorAction SilentlyContinue; throw "stage0 SHA256 mismatch: expected $expected, got $actual" }; \
    $ext = (Resolve-Path .lin\tmp).Path + "\stage0_extract"; if (Test-Path $ext) { Remove-Item -Recurse -Force $ext }; \
    Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path $zip).Path, $ext); \
    Copy-Item "$ext\$pkg\bin\lin.exe" $bin -Force; Remove-Item -Recurse -Force $ext, $zip -ErrorAction SilentlyContinue; \
    Write-Output "Installed verified stage0: $bin"

[unix]
stage0:
    #!/usr/bin/env sh
    set -eu
    ver="{{bootstrap_ver}}"
    dir=".lin/bootstrap/${ver}"
    bin="${dir}/lin"
    if [ -n "${LIN_STAGE0:-}" ] && [ -x "${LIN_STAGE0}" ]; then
        mkdir -p "${dir}"; cp "${LIN_STAGE0}" "${bin}"; chmod +x "${bin}"; exit 0
    fi
    [ -x "${bin}" ] && exit 0
    os="$(uname -s)"; arch="$(uname -m)"
    if [ "${os}" = "Linux" ] && [ "${arch}" = "x86_64" ]; then
        pkg="lin-${ver}-linux-x86_64"; expected="{{bootstrap_sha_linux_x64}}"
    elif [ "${os}" = "Linux" ] && ( [ "${arch}" = "aarch64" ] || [ "${arch}" = "arm64" ] ); then
        pkg="lin-${ver}-linux-aarch64"; expected="{{bootstrap_sha_linux_arm64}}"
    elif [ "${os}" = "Linux" ] && [ "${arch}" = "riscv64" ]; then
        pkg="lin-${ver}-linux-riscv64"; expected="{{bootstrap_sha_linux_rv64}}"
    elif [ "${os}" = "Linux" ] && [ "${arch}" = "loongarch64" ]; then
        pkg="lin-${ver}-linux-loongarch64"; expected="{{bootstrap_sha_linux_la64}}"
    elif [ "${os}" = "Darwin" ] && [ "${arch}" = "arm64" ]; then
        pkg="lin-${ver}-macos-aarch64"; expected="{{bootstrap_sha_macos_arm64}}"
    else
        echo "error: no prebuilt stage0 for ${os}/${arch}; set LIN_STAGE0=/path/to/lin" >&2; exit 1
    fi
    mkdir -p "${dir}" .lin/tmp
    tgz=".lin/tmp/${pkg}.tar.gz"
    url="{{bootstrap_base_url}}/${pkg}.tar.gz"
    echo "Downloading stage0: ${url}"
    curl -fsSL -o "${tgz}" "${url}"
    if command -v sha256sum >/dev/null 2>&1; then actual="$(sha256sum "${tgz}" | awk '{print $1}')"; else actual="$(shasum -a 256 "${tgz}" | awk '{print $1}')"; fi
    if [ "${actual}" != "${expected}" ]; then rm -f "${tgz}"; echo "stage0 SHA256 mismatch: expected ${expected}, got ${actual}" >&2; exit 1; fi
    ext=".lin/tmp/stage0_extract"; rm -rf "${ext}"; mkdir -p "${ext}"
    tar -C "${ext}" -xzf "${tgz}"
    cp "${ext}/${pkg}/bin/lin" "${bin}"; chmod +x "${bin}"
    rm -rf "${ext}" "${tgz}"
    echo "Installed verified stage0: ${bin}"

# 使用 stage0 原生编译器零外部工具链构建当前最新的纯 Lin 编译器
[windows]
build: stage0
    New-Item -ItemType Directory -Force -Path .lin\bin | Out-Null; \
    Get-ChildItem -Path .lin\bin -Filter 'lin.exe.old*' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue; \
    if (Test-Path .lin\bin\lin.exe) { $old = if (Test-Path .lin\bin\lin.exe.old) { ".lin\bin\lin.exe.old.$((Get-Date).Ticks)" } else { '.lin\bin\lin.exe.old' }; Move-Item .lin\bin\lin.exe $old -Force -ErrorAction SilentlyContinue }; \
    & ".lin\bootstrap\{{bootstrap_ver}}\lin.exe" build compiler -o .lin/bin/lin.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
build: stage0
    mkdir -p .lin/bin
    ./.lin/bootstrap/{{bootstrap_ver}}/lin build compiler -o .lin/bin/lin

# 运行测试（默认复用已构建的 .lin/bin/lin 并透传参数，如 `just test std`；改动 compiler 后执行 `just build test`）
test *args="": _ensure-bin
    {{lin}} test {{args}}

# T0 闪电快检（静态卫生 + 基础/核心/标准库与前端/IR 单元测试，跳过重型 backend/cli/e2e，目标 < 15s）
test-fast: hygiene _ensure-bin
    {{lin}} test tests core std compiler/syntax compiler/diag compiler/manifest compiler/ir

# 运行基准测试（默认复用 .lin/bin/lin 并透传参数，如 `just bench compiler --format md`）
bench *args="": _ensure-bin
    {{lin}} bench {{args}}

# 运行端到端热更新微基准（基线 --hot-update + lin patch v2，校验标量与 VM->AOT sret 零堆分配）
[windows]
bench-hot: _ensure-bin
    $ErrorActionPreference = 'Stop'; \
    $dir = '.lin\tmp\bench_hot'; \
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }; \
    New-Item -ItemType Directory -Force -Path "$dir\src" | Out-Null; \
    Copy-Item 'benchmarks\hot_update\main.lin' "$dir\src\main.lin" -Force; \
    Copy-Item 'benchmarks\hot_update\v1\rules.lin' "$dir\src\rules.lin" -Force; \
    try { \
        & .\.lin\bin\lin.exe build "$dir\src" --hot-update --emit-meta "$dir\base.linmeta" -o "$dir\bench_hot.exe"; \
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
        Copy-Item 'benchmarks\hot_update\v2\rules.lin' "$dir\src\rules.lin" -Force; \
        & .\.lin\bin\lin.exe patch --baseline "$dir\base.linmeta" --patch-id 2 -o "$dir\v2.lbc" "$dir\src"; \
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
        & "$dir\bench_hot.exe" "$dir\v2.lbc"; \
        if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } \
    } finally { \
        Remove-Item -Recurse -Force $dir -ErrorAction SilentlyContinue \
    }

[unix]
bench-hot: _ensure-bin
    #!/usr/bin/env sh
    set -eu
    dir=".lin/tmp/bench_hot"
    rm -rf "${dir}"
    mkdir -p "${dir}/src"
    trap 'rm -rf "${dir}"' EXIT
    cp benchmarks/hot_update/main.lin "${dir}/src/main.lin"
    cp benchmarks/hot_update/v1/rules.lin "${dir}/src/rules.lin"
    ./.lin/bin/lin build "${dir}/src" --hot-update --emit-meta "${dir}/base.linmeta" -o "${dir}/bench_hot"
    cp benchmarks/hot_update/v2/rules.lin "${dir}/src/rules.lin"
    ./.lin/bin/lin patch --baseline "${dir}/base.linmeta" --patch-id 2 -o "${dir}/v2.lbc" "${dir}/src"
    "${dir}/bench_hot" "${dir}/v2.lbc"

# 运行指定 .lin 文件或目录（若已存在 .lin/bin/lin 则直接复用；改动 compiler 后请先执行 just build）
run target: _ensure-bin
    {{lin}} run {{target}}

# 格式化指定 .lin 文件（若已存在 .lin/bin/lin 则直接复用）
fmt file: _ensure-bin
    {{lin}} fmt -w {{file}}

# 生成官网与离线 API 文档（core + std -> site/docs/，并同步 site/spec/*.md 供本地 preview-site 预览）
docs: _ensure-bin
    {{lin}} doc core std --format html --home-url ../index.html -o site/docs
    node -e "const fs=require('fs');fs.copyFileSync('docs/spec.md','site/spec/spec.zh-CN.md');fs.copyFileSync('docs/spec.en.md','site/spec/spec.en.md');"

# 自举不动点校验（零外部 gcc/linker）：stage1 == stage2 且通过 lin test
[windows]
bootstrap: build
    $ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force -Path .lin\bin | Out-Null; \
    if (-not $env:LIN_VERIFY_IR) { $env:LIN_VERIFY_IR = '1' }; \
    & .\.lin\bin\lin.exe build compiler --no-cache -o .lin/bin/lin-stage1.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    & .\.lin\bin\lin-stage1.exe build compiler --no-cache -o .lin/bin/lin-stage2.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    $sha = [System.Security.Cryptography.SHA256]::Create(); \
    $h1 = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Resolve-Path .lin/bin/lin-stage1.exe).Path))).Replace('-', ''); \
    $h2 = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Resolve-Path .lin/bin/lin-stage2.exe).Path))).Replace('-', ''); \
    Write-Output "stage1 SHA256: $h1"; Write-Output "stage2 SHA256: $h2"; \
    if ($h1.Length -ne 64 -or $h1 -ne $h2) { throw "bootstrap fixed-point mismatch (stage1=$h1 != stage2=$h2)!" }; \
    & .\.lin\bin\lin-stage2.exe test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    Write-Output 'Bootstrap fixed-point OK (lin-stage1.exe == lin-stage2.exe)'

[unix]
bootstrap: build
    #!/usr/bin/env sh
    set -eu
    export LIN_VERIFY_IR="${LIN_VERIFY_IR:-1}"
    ./.lin/bin/lin build compiler --no-cache -o .lin/bin/lin-stage1
    ./.lin/bin/lin-stage1 build compiler --no-cache -o .lin/bin/lin-stage2
    if command -v sha256sum >/dev/null 2>&1; then
        h1=$(sha256sum .lin/bin/lin-stage1 | awk '{print $1}')
        h2=$(sha256sum .lin/bin/lin-stage2 | awk '{print $1}')
    else
        h1=$(shasum -a 256 .lin/bin/lin-stage1 | awk '{print $1}')
        h2=$(shasum -a 256 .lin/bin/lin-stage2 | awk '{print $1}')
    fi
    echo "stage1 SHA256: $h1"; echo "stage2 SHA256: $h2"
    if [ -z "$h1" ] || [ "$h1" != "$h2" ]; then echo "bootstrap fixed-point mismatch (stage1=$h1 != stage2=$h2)!" >&2; exit 1; fi
    ./.lin/bin/lin-stage2 test
    echo 'Bootstrap fixed-point OK (lin-stage1 == lin-stage2)'

# 基于当前提交构建全 7 平台最小 stage0 快照，上传至 linlang-dev/bootstrap 并回填 Justfile（`just bump-stage0 dry-run` 仅本地演练）
[windows]
bump-stage0 mode="publish" tag="auto": bootstrap
    $ErrorActionPreference = 'Stop'; \
    $mode = '{{mode}}'; \
    if ($mode -ne 'publish' -and $mode -ne 'dry-run') { throw "invalid mode '$mode': expected 'publish' or 'dry-run'" }; \
    $dryRun = ($mode -eq 'dry-run'); \
    $shortSha = (git rev-parse --short HEAD).Trim(); \
    $fullSha = (git rev-parse HEAD).Trim(); \
    $tag = '{{tag}}'; if (-not $tag -or $tag -eq 'auto') { $tag = "stage0-$(Get-Date -Format 'yyyyMMdd')-$shortSha" }; \
    New-Item -ItemType Directory -Force -Path .lin\tmp | Out-Null; \
    $stageRoot = (Resolve-Path .lin\tmp).Path + "\stage0_bump_$tag"; \
    if (Test-Path $stageRoot) { Remove-Item -Recurse -Force $stageRoot }; \
    New-Item -ItemType Directory -Force -Path "$stageRoot\dist" | Out-Null; \
    $targets = @( \
        @{ target = 'x86_64-windows';    osarch = 'windows-x86_64';    ext = 'zip';    bin = 'lin.exe'; key = 'bootstrap_sha_win_x64' }, \
        @{ target = 'aarch64-windows';   osarch = 'windows-aarch64';   ext = 'zip';    bin = 'lin.exe'; key = 'bootstrap_sha_win_arm64' }, \
        @{ target = 'x86_64-linux';      osarch = 'linux-x86_64';      ext = 'tar.gz'; bin = 'lin';     key = 'bootstrap_sha_linux_x64' }, \
        @{ target = 'aarch64-linux';     osarch = 'linux-aarch64';     ext = 'tar.gz'; bin = 'lin';     key = 'bootstrap_sha_linux_arm64' }, \
        @{ target = 'riscv64-linux';     osarch = 'linux-riscv64';     ext = 'tar.gz'; bin = 'lin';     key = 'bootstrap_sha_linux_rv64' }, \
        @{ target = 'loongarch64-linux'; osarch = 'linux-loongarch64'; ext = 'tar.gz'; bin = 'lin';     key = 'bootstrap_sha_linux_la64' }, \
        @{ target = 'aarch64-macos';     osarch = 'macos-aarch64';     ext = 'tar.gz'; bin = 'lin';     key = 'bootstrap_sha_macos_arm64' } \
    ); \
    Write-Output "=== Building 7-platform stage0 snapshot: $tag (commit $shortSha) ==="; \
    $prevMaxProcs = $env:LIN_MAXPROCS; if (-not $prevMaxProcs) { $env:LIN_MAXPROCS = '2' }; \
    $stage2 = (Resolve-Path '.lin\bin\lin-stage2.exe').Path; \
    $isHostArm64 = ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString() -eq 'Arm64'); \
    $hostTarget = if ($isHostArm64) { 'aarch64-windows' } else { 'x86_64-windows' }; \
    $queue = [System.Collections.Queue]::new(); \
    foreach ($t in $targets) { \
        $pkg = "lin-$tag-$($t.osarch)"; \
        $binDir = "$stageRoot\pkg\$pkg\bin"; \
        New-Item -ItemType Directory -Force -Path $binDir | Out-Null; \
        $outBin = "$binDir\$($t.bin)"; \
        if ($t.target -eq $hostTarget) { \
            Copy-Item $stage2 $outBin -Force; \
            Write-Output "  [reuse] $($t.target) -> $outBin" \
        } else { \
            $queue.Enqueue(@{ target = $t.target; outBin = $outBin; out = "$stageRoot\build_$($t.target).out"; err = "$stageRoot\build_$($t.target).err" }) \
        } \
    }; \
    try { \
        $running = [System.Collections.ArrayList]::new(); \
        $fail = 0; \
        while ($queue.Count -gt 0 -or $running.Count -gt 0) { \
            while ($queue.Count -gt 0 -and $running.Count -lt 3) { \
                $job = $queue.Dequeue(); \
                $p = Start-Process -FilePath $stage2 -ArgumentList @('build', 'compiler', '--target', $job.target, '--no-cache', '-o', $job.outBin) -NoNewWindow -PassThru -RedirectStandardOutput $job.out -RedirectStandardError $job.err; \
                $null = $p.Handle; \
                $null = $running.Add(@{ job = $job; proc = $p }) \
            }; \
            $doneAny = $false; \
            for ($i = $running.Count - 1; $i -ge 0; $i--) { \
                $item = $running[$i]; \
                if ($item.proc.HasExited) { \
                    $item.proc.WaitForExit(); \
                    if ($item.proc.ExitCode -ne 0) { \
                        Write-Output "  [FAIL] $($item.job.target)"; \
                        if (Test-Path $item.job.out) { Get-Content $item.job.out | Write-Output }; \
                        if (Test-Path $item.job.err) { Get-Content $item.job.err | Write-Output }; \
                        $fail = $item.proc.ExitCode \
                    } else { \
                        Write-Output "  [ok]    $($item.job.target)" \
                    }; \
                    $running.RemoveAt($i); $doneAny = $true \
                } \
            }; \
            if (-not $doneAny -and $running.Count -gt 0) { Start-Sleep -Milliseconds 50 } \
        }; \
        if ($fail -ne 0) { exit $fail } \
    } finally { \
        if ($null -eq $prevMaxProcs) { Remove-Item Env:\LIN_MAXPROCS -ErrorAction SilentlyContinue } else { $env:LIN_MAXPROCS = $prevMaxProcs } \
    }; \
    & "$stageRoot\pkg\lin-$tag-$(if ($isHostArm64) { 'windows-aarch64' } else { 'windows-x86_64' })\bin\lin.exe" version; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    if (Get-Command wsl.exe -ErrorAction SilentlyContinue) { \
        $wslLinuxBin = (wsl.exe wslpath -a (("$stageRoot\pkg\lin-$tag-linux-x86_64\bin\lin") -replace '\\', '/')).Trim(); \
        wsl.exe bash -c "chmod +x '$wslLinuxBin' && '$wslLinuxBin' version"; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } \
    }; \
    Add-Type -AssemblyName System.IO.Compression.FileSystem; \
    $shaAlg = [System.Security.Cryptography.SHA256]::Create(); \
    $hashes = @{}; $sumLines = @(); $assets = @(); \
    foreach ($t in $targets) { \
        $pkg = "lin-$tag-$($t.osarch)"; \
        $archiveName = "$pkg.$($t.ext)"; \
        $archivePath = "$stageRoot\dist\$archiveName"; \
        if ($t.ext -eq 'zip') { \
            [System.IO.Compression.ZipFile]::CreateFromDirectory("$stageRoot\pkg\$pkg", $archivePath, [System.IO.Compression.CompressionLevel]::Optimal, $true) \
        } else { \
            & tar -C "$stageRoot\pkg" -czf $archivePath $pkg; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } \
        }; \
        $h = [System.BitConverter]::ToString($shaAlg.ComputeHash([System.IO.File]::ReadAllBytes($archivePath))).Replace('-', '').ToLower(); \
        $hashes[$t.key] = $h; \
        $sumLines += "$h  $archiveName"; \
        $assets += $archivePath; \
        $mb = [Math]::Round((Get-Item $archivePath).Length / 1MB, 2); \
        Write-Output ("  {0,-42} {1,6} MB  {2}" -f $archiveName, $mb, $h) \
    }; \
    $sumFile = "$stageRoot\dist\SHA256SUMS.txt"; \
    [System.IO.File]::WriteAllText($sumFile, ($sumLines -join "`n") + "`n", (New-Object System.Text.UTF8Encoding($false))); \
    $assets += $sumFile; \
    if ($dryRun) { Write-Output "Dry-run complete: $stageRoot\dist (not uploaded, Justfile unchanged)"; exit 0 }; \
    $notes = "Stage0 bootstrap snapshot built from {{lin_org}}/lin@$fullSha"; \
    & gh release create $tag @assets -R "{{lin_org}}/bootstrap" --title "Lin Stage0 $tag" --notes $notes; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    $jf = [System.IO.File]::ReadAllText((Resolve-Path 'justfile').Path); \
    $jf = [regex]::Replace($jf, '(?m)^bootstrap_repo := "[^"]*"$', 'bootstrap_repo := "bootstrap"'); \
    $jf = [regex]::Replace($jf, '(?m)^bootstrap_ver := "[^"]*"$', "bootstrap_ver := `"$tag`""); \
    foreach ($k in $hashes.Keys) { \
        $jf = [regex]::Replace($jf, "(?m)^$k := `"[^`"]*`"$", "$k := `"$($hashes[$k])`"") \
    }; \
    [System.IO.File]::WriteAllText((Resolve-Path 'justfile').Path, $jf.Replace("`r`n", "`n"), (New-Object System.Text.UTF8Encoding($false))); \
    Write-Output "Published {{lin_org}}/bootstrap@$tag and updated justfile. Run 'just bootstrap' to verify clean stage0 download."

[unix]
bump-stage0 mode="publish" tag="auto": bootstrap
    #!/usr/bin/env bash
    set -euo pipefail
    mode="{{mode}}"
    if [ "$mode" != "publish" ] && [ "$mode" != "dry-run" ]; then
        echo "invalid mode '$mode': expected 'publish' or 'dry-run'" >&2; exit 1
    fi
    short_sha="$(git rev-parse --short HEAD)"
    full_sha="$(git rev-parse HEAD)"
    tag="{{tag}}"
    if [ -z "$tag" ] || [ "$tag" = "auto" ]; then tag="stage0-$(date +%Y%m%d)-${short_sha}"; fi
    dry_run="$([ "$mode" = "dry-run" ] && echo true || echo false)"
    stage_root="$(pwd)/.lin/tmp/stage0_bump_${tag}"
    rm -rf "$stage_root"
    mkdir -p "$stage_root/dist"
    stage2="$(pwd)/.lin/bin/lin-stage2"
    echo "=== Building 7-platform stage0 snapshot: ${tag} (commit ${short_sha}) ==="
    entries=(
        "x86_64-windows:windows-x86_64:zip:lin.exe:bootstrap_sha_win_x64"
        "aarch64-windows:windows-aarch64:zip:lin.exe:bootstrap_sha_win_arm64"
        "x86_64-linux:linux-x86_64:tar.gz:lin:bootstrap_sha_linux_x64"
        "aarch64-linux:linux-aarch64:tar.gz:lin:bootstrap_sha_linux_arm64"
        "riscv64-linux:linux-riscv64:tar.gz:lin:bootstrap_sha_linux_rv64"
        "loongarch64-linux:linux-loongarch64:tar.gz:lin:bootstrap_sha_linux_la64"
        "aarch64-macos:macos-aarch64:tar.gz:lin:bootstrap_sha_macos_arm64"
    )
    for e in "${entries[@]}"; do
        IFS=':' read -r target osarch ext bin key <<< "$e"
        pkg="lin-${tag}-${osarch}"
        mkdir -p "${stage_root}/pkg/${pkg}/bin"
        "$stage2" build compiler --target "$target" --no-cache -o "${stage_root}/pkg/${pkg}/bin/${bin}"
        if [ "$bin" = "lin" ]; then chmod +x "${stage_root}/pkg/${pkg}/bin/${bin}"; fi
        echo "  [ok] ${target}"
    done
    sum_file="${stage_root}/dist/SHA256SUMS.txt"
    : > "$sum_file"
    assets=()
    declare -A hashes=()
    for e in "${entries[@]}"; do
        IFS=':' read -r target osarch ext bin key <<< "$e"
        pkg="lin-${tag}-${osarch}"
        archive="${pkg}.${ext}"
        out="${stage_root}/dist/${archive}"
        if [ "$ext" = "zip" ]; then
            (cd "${stage_root}/pkg" && zip -q -r "$out" "$pkg")
        else
            tar -C "${stage_root}/pkg" -czf "$out" "$pkg"
        fi
        if command -v sha256sum >/dev/null 2>&1; then h="$(sha256sum "$out" | awk '{print $1}')"; else h="$(shasum -a 256 "$out" | awk '{print $1}')"; fi
        hashes["$key"]="$h"
        printf '%s  %s\n' "$h" "$archive" >> "$sum_file"
        assets+=("$out")
        echo "  ${archive}  ${h}"
    done
    assets+=("$sum_file")
    if [ "$dry_run" = "true" ] || [ "$dry_run" = "1" ]; then
        echo "Dry-run complete: ${stage_root}/dist (not uploaded, Justfile unchanged)"
        exit 0
    fi
    gh release create "$tag" "${assets[@]}" -R "{{lin_org}}/bootstrap" --title "Lin Stage0 ${tag}" --notes "Stage0 bootstrap snapshot built from {{lin_org}}/lin@${full_sha}"
    python3 - "$tag" "${hashes[bootstrap_sha_win_x64]}" "${hashes[bootstrap_sha_win_arm64]}" "${hashes[bootstrap_sha_linux_x64]}" "${hashes[bootstrap_sha_linux_arm64]}" "${hashes[bootstrap_sha_linux_rv64]}" "${hashes[bootstrap_sha_linux_la64]}" "${hashes[bootstrap_sha_macos_arm64]}" <<'PY'
    import re, sys
    tag, wx64, wa64, lx64, la64, lrv, llo, ma64 = sys.argv[1:]
    with open('justfile', 'r', encoding='utf-8') as f:
        s = f.read()
    updates = {
        'bootstrap_repo': 'bootstrap',
        'bootstrap_ver': tag,
        'bootstrap_sha_win_x64': wx64,
        'bootstrap_sha_win_arm64': wa64,
        'bootstrap_sha_linux_x64': lx64,
        'bootstrap_sha_linux_arm64': la64,
        'bootstrap_sha_linux_rv64': lrv,
        'bootstrap_sha_linux_la64': llo,
        'bootstrap_sha_macos_arm64': ma64,
    }
    for k, v in updates.items():
        s = re.sub(rf'(?m)^{k} := "[^"]*"$', f'{k} := "{v}"', s)
    with open('justfile', 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    PY
    echo "Published {{lin_org}}/bootstrap@${tag} and updated justfile. Run 'just bootstrap' to verify clean stage0 download."

# 分层全平台测试矩阵（默认启用 LIN_SLOW_TESTS=1；Tier 1 宿主机全量 + Tier 2 沙箱 VM 全量 + Tier 3 跨架构 QEMU 核心 E2E + Tier 4 无宿主机交叉构建）
[windows]
test-all: hygiene build
    $ErrorActionPreference = 'Stop'; \
    New-Item -ItemType Directory -Force -Path .lin\tmp, .lin\bin | Out-Null; \
    if (-not $env:LIN_VERIFY_IR) { $env:LIN_VERIFY_IR = '1' }; \
    if (-not $env:LIN_SLOW_TESTS) { $env:LIN_SLOW_TESTS = '1' }; \
    Write-Output '=== [Tier 1a] Stage2 self-bootstrap + Linux/WASM32-none compiler builds (parallel) ==='; \
    $prevMaxProcs = $env:LIN_MAXPROCS; \
    if (-not $prevMaxProcs) { $env:LIN_MAXPROCS = '2' }; \
    $t1aJobs = @( \
        @{ name = 'stage2'; args = @('build', 'compiler', '--no-cache', '-o', '.lin\tmp\lin_stage2.exe') }, \
        @{ name = 'linux';  args = @('build', '--target', 'x86_64-linux', 'compiler', '-o', '.lin\bin\lin') }, \
        @{ name = 'wasm32'; args = @('build', '--target', 'wasm32-none', 'compiler', '-o', '.lin\tmp\playground_test.wasm') } \
    ); \
    $t1aProcs = @(); \
    try { \
        foreach ($j in $t1aJobs) { \
            $out = ".lin\tmp\t1a_$($j.name).out"; $err = ".lin\tmp\t1a_$($j.name).err"; \
            $p = Start-Process -FilePath '.\.lin\bin\lin.exe' -ArgumentList $j.args -NoNewWindow -PassThru -RedirectStandardOutput $out -RedirectStandardError $err; \
            $null = $p.Handle; \
            $t1aProcs += @{ name = $j.name; proc = $p; out = $out; err = $err } \
        }; \
        $t1aFail = 0; \
        $pending = [System.Collections.ArrayList]::new($t1aProcs); \
        while ($pending.Count -gt 0) { \
            $doneAny = $false; \
            for ($i = $pending.Count - 1; $i -ge 0; $i--) { \
                $item = $pending[$i]; \
                if ($item.proc.HasExited) { \
                    $item.proc.WaitForExit(); \
                    if (Test-Path $item.out) { Get-Content $item.out | Write-Output }; \
                    if (Test-Path $item.err) { Get-Content $item.err | Write-Output }; \
                    if ($item.proc.ExitCode -ne 0) { $t1aFail = $item.proc.ExitCode }; \
                    $pending.RemoveAt($i); \
                    $doneAny = $true \
                } \
            }; \
            if (-not $doneAny -and $pending.Count -gt 0) { Start-Sleep -Milliseconds 50 } \
        }; \
        if ($t1aFail -ne 0) { exit $t1aFail }; \
    } finally { \
        if ($null -eq $prevMaxProcs) { Remove-Item Env:\LIN_MAXPROCS -ErrorAction SilentlyContinue } else { $env:LIN_MAXPROCS = $prevMaxProcs } \
    }; \
    Write-Output '=== [Tier 1b] Windows x86_64 full test suite ==='; \
    & .\.lin\bin\lin.exe test --no-cache; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    Write-Output '=== [Tier 2a] JS full test suite ==='; \
    & .\.lin\bin\lin.exe test --target js --no-cache tests core std; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    if (-not (Get-Command wsl.exe -ErrorAction SilentlyContinue)) { Write-Output '(skip WSL: wsl.exe not found)'; exit 0 }; \
    $wslDir = (wsl.exe wslpath -a ((Get-Location).Path -replace '\\', '/')).Trim(); \
    $wslMaxProcs = if ($env:LIN_MAXPROCS -and $env:LIN_MAXPROCS -match '^[1-9][0-9]*$') { "export LIN_MAXPROCS=$($env:LIN_MAXPROCS)" } else { '# LIN_MAXPROCS not set on host' }; \
    $shPath = Join-Path (Get-Location).Path '.lin\tmp\just_test_all_wsl.sh'; \
    $sh = @( \
        '#!/usr/bin/env bash', \
        'set -euo pipefail', \
        'export PATH="$HOME/.local/bin:$PATH"', \
        'export LIN_VERIFY_IR="${LIN_VERIFY_IR:-1}"', \
        'export LIN_SLOW_TESTS="${LIN_SLOW_TESTS:-1}"', \
        $wslMaxProcs, \
        ('cd "' + $wslDir + '"'), \
        'chmod +x .lin/bin/lin', \
        'run_pool() {', \
        '	local max_j="$1"; shift', \
        '	if [ -n "${LIN_MAXPROCS:-}" ] && [ "$LIN_MAXPROCS" -gt 0 ] 2>/dev/null && [ "$LIN_MAXPROCS" -lt "$max_j" ]; then max_j="$LIN_MAXPROCS"; fi', \
        '	local pids=() logs=() dones=() rc=0 idx=0', \
        '	reap_done() {', \
        '		local next_pids=() next_logs=() next_dones=() reaped=0 i', \
        '		for i in "${!pids[@]}"; do', \
        '			if [ -f "${dones[$i]}" ]; then', \
        '				if ! wait "${pids[$i]}"; then rc=1; fi', \
        '				cat "${logs[$i]}"', \
        '				rm -f "${dones[$i]}"', \
        '				reaped=1', \
        '			else', \
        '				next_pids+=("${pids[$i]}")', \
        '				next_logs+=("${logs[$i]}")', \
        '				next_dones+=("${dones[$i]}")', \
        '			fi', \
        '		done', \
        '		pids=(${next_pids[@]+"${next_pids[@]}"})', \
        '		logs=(${next_logs[@]+"${next_logs[@]}"})', \
        '		dones=(${next_dones[@]+"${next_dones[@]}"})', \
        '		return $((1 - reaped))', \
        '	}', \
        '	for cmd in "$@"; do', \
        '		while [ "${#pids[@]}" -ge "$max_j" ]; do', \
        '			reap_done || sleep 0.05', \
        '		done', \
        '		idx=$((idx + 1))', \
        '		local lf=".lin/tmp/pool_${idx}.log"', \
        '		local df=".lin/tmp/pool_${idx}.done"', \
        '		rm -f "$df"', \
        '		( ec=0; bash -c "$cmd" >"$lf" 2>&1 || ec=$?; : >"$df"; exit "$ec" ) &', \
        '		pids+=($!); logs+=("$lf"); dones+=("$df")', \
        '	done', \
        '	while [ "${#pids[@]}" -gt 0 ]; do', \
        '		reap_done || sleep 0.05', \
        '	done', \
        '	return "$rc"', \
        '}', \
        'echo "=== [Tier 1c] WSL Linux x86_64 full test suite ==="', \
        't1c_args=(--no-cache)', \
        'if [ -z "${LIN_MAXPROCS:-}" ] && [ -r /proc/meminfo ]; then', \
        '	mem_kb=""', \
        '	while read -r k v _; do if [ "$k" = "MemTotal:" ]; then mem_kb="$v"; break; fi; done < /proc/meminfo', \
        '	if [ -n "$mem_kb" ] && [ "$mem_kb" -lt 12582912 ] 2>/dev/null; then t1c_args=(-j 2 --no-cache); fi', \
        'fi', \
        './.lin/bin/lin test "${t1c_args[@]}"', \
        'echo "=== [Tier 2b] WSL wasm32-wasi full test suite ==="', \
        './.lin/bin/lin test --target wasm32-wasi --no-cache tests core std', \
        'echo "=== [Tier 3] WSL QEMU cross-arch core E2E (parallel) ==="', \
        't3_cmds=()', \
        'for entry in "aarch64-linux:qemu-aarch64:/usr/aarch64-linux-gnu" "riscv64-linux:qemu-riscv64:/usr/riscv64-linux-gnu" "loongarch64-linux:qemu-loongarch64:/usr/loongarch64-linux-gnu"; do', \
        '	IFS=":" read -r t q sys <<< "$entry"', \
        '	if command -v "$q" >/dev/null 2>&1 || command -v "${q}-static" >/dev/null 2>&1; then', \
        '		if [ -d "$sys" ]; then', \
        '			t3_cmds+=("echo \"--- Tier 3 QEMU: $t ---\" && ./.lin/bin/lin test -j 2 --target \"$t\" --no-cache tests core/math core/simd core/mem core/bits core/sync std/sync std/strings std/serde std/json core/sort std/ffi")', \
        '		else', \
        '			t3_cmds+=("echo \"--- Tier 3 QEMU: $t ---\" && ./.lin/bin/lin test -j 2 --target \"$t\" --no-cache tests core/math core/simd core/mem core/bits core/sync std/sync std/strings std/serde std/json core/sort")', \
        '		fi', \
        '	else', \
        '		echo "--- Tier 3 skip ($q not installed): $t ---"', \
        '	fi', \
        'done', \
        'if [ "${#t3_cmds[@]}" -gt 0 ]; then run_pool 2 "${t3_cmds[@]}"; fi', \
        'echo "=== [Tier 4] Mobile / multi-OS / bare-metal cross-build gate (parallel) ==="', \
        'cat > .lin/tmp/cross_smoke.lin <<"LIN_EOF"', \
        'import core.math', \
        'import std.strings', \
        'pub fun Main() {', \
        '	let xs = List[I64].WithCapacity(8)', \
        '	xs.Reserve(8)', \
        '	let a = [1, 2, 3]', \
        '	xs.AppendSlice(a[..])', \
        '	xs.AppendAll(xs)', \
        '	let s = (6.626e-34).ToString()', \
        '	let r = math.Sqrt(1e-300) * 1e150', \
        '	Println("ok len=" + xs.Len().ToString() + " f=" + s + " sq=" + r.ToString())', \
        '}', \
        'LIN_EOF', \
        'cat > .lin/tmp/static_smoke.lin <<"LIN_EOF"', \
        '@Export("lin_static_add")', \
        'pub fun Add(a: I64, b: I64) -> I64 { a + b }', \
        'LIN_EOF', \
        'run_pool 4 \', \
        '	"./.lin/bin/lin build --target aarch64-android --shared examples/mobile_lib -o .lin/tmp/libmobile_android.so" \', \
        '	"./.lin/bin/lin build --target aarch64-ios --static examples/mobile_lib -o .lin/tmp/libmobile_ios.a" \', \
        '	"./.lin/bin/lin build --target aarch64-ohos --shared examples/mobile_lib -o .lin/tmp/libmobile_ohos.so" \', \
        '	"./.lin/bin/lin build --target x86_64-freebsd .lin/tmp/cross_smoke.lin -o .lin/tmp/smoke_freebsd" \', \
        '	"./.lin/bin/lin build --target aarch64-macos .lin/tmp/cross_smoke.lin -o .lin/tmp/smoke_macos" \', \
        '	"./.lin/bin/lin build --target aarch64-windows .lin/tmp/cross_smoke.lin -o .lin/tmp/smoke_win_arm64.exe" \', \
        '	"./.lin/bin/lin build --target riscv32-none --bare examples/bare_riscv32 -o .lin/tmp/bare_rv32.elf" \', \
        '	"./.lin/bin/lin build --target riscv64-none --bare examples/bare_riscv32 -o .lin/tmp/bare_rv64.elf" \', \
        '	"./.lin/bin/lin build --target thumbv7em-none --bare examples/bare_riscv32 -o .lin/tmp/bare_cm4.elf" \', \
        '	"./.lin/bin/lin build --target x86_64-uefi examples/uefi_hello -o .lin/tmp/uefi_x64.efi" \', \
        '	"./.lin/bin/lin build --target aarch64-uefi examples/uefi_hello -o .lin/tmp/uefi_arm64.efi" \', \
        '	"./.lin/bin/lin build --target riscv64-uefi examples/uefi_hello -o .lin/tmp/uefi_rv64.efi" \', \
        '	"./.lin/bin/lin build --target loongarch64-uefi examples/uefi_hello -o .lin/tmp/uefi_la64.efi" \', \
        '	"./.lin/bin/lin build --target x86_64-none tests/bare/bare64_kernel.lin -o .lin/tmp/bare64_x64.elf" \', \
        '	"./.lin/bin/lin build --target aarch64-none tests/bare/bare64_kernel.lin -o .lin/tmp/bare64_arm64.elf" \', \
        '	"./.lin/bin/lin build --target loongarch64-none tests/bare/bare64_kernel.lin -o .lin/tmp/bare64_la64.elf" \', \
        '	"./.lin/bin/lin build --target x86_64-none --bare --opt default tests/bare/bare64_qemu_smoke.lin -o .lin/tmp/bare64_smoke_x64.elf" \', \
        '	"./.lin/bin/lin build --target x86_64-none --bare --opt size tests/bare/bare64_qemu_smoke.lin -o .lin/tmp/bare64_smoke_x64_size.elf" \', \
        '	"./.lin/bin/lin build --target aarch64-none --bare --opt default tests/bare/bare64_qemu_smoke.lin -o .lin/tmp/bare64_smoke_arm64.elf" \', \
        '	"./.lin/bin/lin build --target aarch64-none --bare --opt size tests/bare/bare64_qemu_smoke.lin -o .lin/tmp/bare64_smoke_arm64_size.elf" \', \
        '	"./.lin/bin/lin build --target riscv32-none --bare tests/bare/bare_e2e.lin -o .lin/tmp/bare_e2e_rv32.elf" \', \
        '	"./.lin/bin/lin build --target riscv64-none --bare tests/bare/bare_e2e.lin -o .lin/tmp/bare_e2e_rv64.elf" \', \
        '	"./.lin/bin/lin build --target thumbv7em-none --bare tests/bare/bare_e2e.lin -o .lin/tmp/bare_e2e_cm4.elf" \', \
        '	"./.lin/bin/lin build --target x86_64-linux --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_x64.a" \', \
        '	"./.lin/bin/lin build --target x86_64-windows --static .lin/tmp/static_smoke.lin -o .lin/tmp/smoke_win.lib" \', \
        '	"./.lin/bin/lin build --target aarch64-ios --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_ios.a" \', \
        '	"./.lin/bin/lin build --target aarch64-ohos --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_ohos.a" \', \
        '	"./.lin/bin/lin build --target riscv64-linux --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_rv64.a" \', \
        '	"./.lin/bin/lin build --target loongarch64-linux --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_la64.a"', \
        'run_pool 3 \', \
        '	"if command -v qemu-system-riscv32 >/dev/null 2>&1; then echo \"--- Tier 4 QEMU bare: riscv32-none ---\"; timeout 15 qemu-system-riscv32 -M virt -bios none -nographic -kernel .lin/tmp/bare_e2e_rv32.elf; else echo \"[skip] qemu-system-riscv32 not found\"; fi" \', \
        '	"if command -v qemu-system-riscv64 >/dev/null 2>&1; then echo \"--- Tier 4 QEMU bare: riscv64-none ---\"; timeout 15 qemu-system-riscv64 -M virt -bios none -nographic -kernel .lin/tmp/bare_e2e_rv64.elf; else echo \"[skip] qemu-system-riscv64 not found\"; fi" \', \
        '	"if command -v qemu-system-arm >/dev/null 2>&1; then echo \"--- Tier 4 QEMU bare: thumbv7em-none ---\"; timeout 15 qemu-system-arm -M netduinoplus2 -nographic -semihosting-config enable=on,target=native -kernel .lin/tmp/bare_e2e_cm4.elf; echo BARE_CM4_OK; else echo \"[skip] qemu-system-arm not found\"; fi" \', \
        '	"if command -v qemu-system-x86_64 >/dev/null 2>&1; then echo \"--- Tier 4 QEMU bare: x86_64-none ---\"; timeout -k 1 2 qemu-system-x86_64 -M pc -cpu qemu64,+popcnt -m 128M -net none -nographic -no-reboot -monitor none -device isa-debug-exit,iobase=0xf4,iosize=0x04 -kernel .lin/tmp/bare64_smoke_x64.elf </dev/null >.lin/tmp/bare64_x64.log 2>&1 && grep -a -q \"BARE64_X64_OK\" .lin/tmp/bare64_x64.log && timeout -k 1 2 qemu-system-x86_64 -M pc -cpu qemu64,+popcnt -m 128M -net none -nographic -no-reboot -monitor none -device isa-debug-exit,iobase=0xf4,iosize=0x04 -kernel .lin/tmp/bare64_smoke_x64_size.elf </dev/null >.lin/tmp/bare64_x64_size.log 2>&1 && grep -a -q \"BARE64_X64_OK\" .lin/tmp/bare64_x64_size.log && echo BARE64_X64_OK; else echo \"[skip] qemu-system-x86_64 not found\"; fi" \', \
        '	"if command -v qemu-system-aarch64 >/dev/null 2>&1; then echo \"--- Tier 4 QEMU bare: aarch64-none ---\"; timeout -k 1 2 qemu-system-aarch64 -M virt -cpu cortex-a57 -m 128M -nographic -monitor none -semihosting-config enable=on,target=native -kernel .lin/tmp/bare64_smoke_arm64.elf </dev/null >.lin/tmp/bare64_arm64.log 2>&1 && grep -a -q \"BARE64_ARM64_OK\" .lin/tmp/bare64_arm64.log && timeout -k 1 2 qemu-system-aarch64 -M virt -cpu cortex-a57 -m 128M -nographic -monitor none -semihosting-config enable=on,target=native -kernel .lin/tmp/bare64_smoke_arm64_size.elf </dev/null >.lin/tmp/bare64_arm64_size.log 2>&1 && grep -a -q \"BARE64_ARM64_OK\" .lin/tmp/bare64_arm64_size.log && echo BARE64_ARM64_OK; else echo \"[skip] qemu-system-aarch64 not found\"; fi" \', \
        '	"if command -v qemu-system-aarch64 >/dev/null 2>&1 && [ -f /usr/share/qemu-efi-aarch64/QEMU_EFI.fd ]; then echo \"--- Tier 4 QEMU UEFI: aarch64-uefi ---\"; rm -rf /tmp/lin_uefi_esp_arm64 && mkdir -p /tmp/lin_uefi_esp_arm64/EFI/BOOT && cp .lin/tmp/uefi_arm64.efi /tmp/lin_uefi_esp_arm64/EFI/BOOT/BOOTAA64.EFI; (timeout -k 2 10 qemu-system-aarch64 -M virt -cpu cortex-a57 -m 256M -nographic -monitor none -bios /usr/share/qemu-efi-aarch64/QEMU_EFI.fd -drive file=fat:rw:/tmp/lin_uefi_esp_arm64,format=raw -net none </dev/null >/tmp/lin_uefi_arm64.log 2>&1 || true); grep -a -q \"Hello from Lin UEFI!\" /tmp/lin_uefi_arm64.log && echo UEFI_ARM64_OK; else echo \"[skip] qemu-system-aarch64 / QEMU_EFI.fd not found\"; fi" \', \
        '	"OVMF_FW=\"\"; if [ -f /usr/share/ovmf/OVMF.fd ]; then OVMF_FW=/usr/share/ovmf/OVMF.fd; elif [ -f /usr/share/OVMF/OVMF_CODE.fd ]; then OVMF_FW=/usr/share/OVMF/OVMF_CODE.fd; fi; if command -v qemu-system-x86_64 >/dev/null 2>&1 && [ -n \"\$OVMF_FW\" ]; then echo \"--- Tier 4 QEMU UEFI: x86_64-uefi ---\"; rm -rf /tmp/lin_uefi_esp_x64 && mkdir -p /tmp/lin_uefi_esp_x64/EFI/BOOT && cp .lin/tmp/uefi_x64.efi /tmp/lin_uefi_esp_x64/EFI/BOOT/BOOTX64.EFI; (timeout -k 2 10 qemu-system-x86_64 -m 256M -nographic -monitor none -bios \"\$OVMF_FW\" -drive file=fat:rw:/tmp/lin_uefi_esp_x64,format=raw -net none </dev/null >/tmp/lin_uefi_x64.log 2>&1 || true); grep -a -q \"Hello from Lin UEFI!\" /tmp/lin_uefi_x64.log && echo UEFI_X64_OK; else echo \"[skip] qemu-system-x86_64 / OVMF.fd not found\"; fi" \', \
        '	"if command -v qemu-system-riscv64 >/dev/null 2>&1 && [ -f /usr/share/qemu-efi-riscv64/RISCV_VIRT_CODE.fd ]; then echo \"--- Tier 4 QEMU UEFI: riscv64-uefi ---\"; rm -rf /tmp/lin_uefi_esp_rv64 && mkdir -p /tmp/lin_uefi_esp_rv64/EFI/BOOT && cp .lin/tmp/uefi_rv64.efi /tmp/lin_uefi_esp_rv64/EFI/BOOT/BOOTRISCV64.EFI; (timeout -k 2 15 qemu-system-riscv64 -M virt -m 256M -nographic -monitor none -drive if=pflash,format=raw,unit=0,file=/usr/share/qemu-efi-riscv64/RISCV_VIRT_CODE.fd,readonly=on -drive if=none,id=hd0,file=fat:rw:/tmp/lin_uefi_esp_rv64,format=raw -device virtio-blk-device,drive=hd0 -net none </dev/null >/tmp/lin_uefi_rv64.log 2>&1 || true); grep -a -q \"Hello from Lin UEFI!\" /tmp/lin_uefi_rv64.log && echo UEFI_RV64_OK; else echo \"[skip] qemu-system-riscv64 / RISCV_VIRT_CODE.fd not found\"; fi" \', \
        '	"if command -v qemu-system-loongarch64 >/dev/null 2>&1 && [ -f /usr/share/qemu-efi-loongarch64/QEMU_EFI.fd ]; then echo \"--- Tier 4 QEMU UEFI: loongarch64-uefi ---\"; rm -rf /tmp/lin_uefi_esp_la64 && mkdir -p /tmp/lin_uefi_esp_la64/EFI/BOOT && cp .lin/tmp/uefi_la64.efi /tmp/lin_uefi_esp_la64/EFI/BOOT/BOOTLOONGARCH64.EFI; (timeout -k 2 15 qemu-system-loongarch64 -M virt -m 1G -nographic -monitor none -bios /usr/share/qemu-efi-loongarch64/QEMU_EFI.fd -drive file=fat:rw:/tmp/lin_uefi_esp_la64,format=raw -net none </dev/null >/tmp/lin_uefi_la64.log 2>&1 || true); grep -a -q \"Hello from Lin UEFI!\" /tmp/lin_uefi_la64.log && echo UEFI_LA64_OK; else echo \"[skip] qemu-system-loongarch64 / QEMU_EFI.fd not found\"; fi"', \
        'echo "=== ALL PLATFORM TESTS PASSED ==="' \
    ) -join "`n"; \
    [System.IO.File]::WriteAllText($shPath, $sh + "`n", (New-Object System.Text.UTF8Encoding($false))); \
    $wslSh = (wsl.exe wslpath -a ($shPath -replace '\\', '/')).Trim(); \
    wsl.exe bash "$wslSh"; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
test-all: hygiene build
    #!/usr/bin/env bash
    set -euo pipefail
    export PATH="$HOME/.local/bin:$PATH"
    export LIN_VERIFY_IR="${LIN_VERIFY_IR:-1}"
    export LIN_SLOW_TESTS="${LIN_SLOW_TESTS:-1}"
    mkdir -p .lin/tmp
    run_pool() {
    	local max_j="$1"; shift
    	if [ -n "${LIN_MAXPROCS:-}" ] && [ "$LIN_MAXPROCS" -gt 0 ] 2>/dev/null && [ "$LIN_MAXPROCS" -lt "$max_j" ]; then max_j="$LIN_MAXPROCS"; fi
    	local pids=() logs=() dones=() rc=0 idx=0
    	reap_done() {
    		local next_pids=() next_logs=() next_dones=() reaped=0 i
    		for i in "${!pids[@]}"; do
    			if [ -f "${dones[$i]}" ]; then
    				if ! wait "${pids[$i]}"; then rc=1; fi
    				cat "${logs[$i]}"
    				rm -f "${dones[$i]}"
    				reaped=1
    			else
    				next_pids+=("${pids[$i]}")
    				next_logs+=("${logs[$i]}")
    				next_dones+=("${dones[$i]}")
    			fi
    		done
    		pids=(${next_pids[@]+"${next_pids[@]}"})
    		logs=(${next_logs[@]+"${next_logs[@]}"})
    		dones=(${next_dones[@]+"${next_dones[@]}"})
    		return $((1 - reaped))
    	}
    	for cmd in "$@"; do
    		while [ "${#pids[@]}" -ge "$max_j" ]; do
    			reap_done || sleep 0.05
    		done
    		idx=$((idx + 1))
    		local lf=".lin/tmp/pool_${idx}.log"
    		local df=".lin/tmp/pool_${idx}.done"
    		rm -f "$df"
    		( ec=0; bash -c "$cmd" >"$lf" 2>&1 || ec=$?; : >"$df"; exit "$ec" ) &
    		pids+=($!); logs+=("$lf"); dones+=("$df")
    	done
    	while [ "${#pids[@]}" -gt 0 ]; do
    		reap_done || sleep 0.05
    	done
    	return "$rc"
    }
    echo "=== [Tier 1a] Stage2 self-bootstrap + WASM32-none compiler build (parallel) ==="
    run_pool 2 \
    	"./.lin/bin/lin build compiler --no-cache -o .lin/tmp/lin_stage2" \
    	"./.lin/bin/lin build --target wasm32-none compiler -o .lin/tmp/playground_test.wasm"
    echo "=== [Tier 1b] Native full test suite ==="
    ./.lin/bin/lin test --no-cache
    echo "=== [Tier 2a] JS full test suite ==="
    ./.lin/bin/lin test --target js --no-cache tests core std
    echo "=== [Tier 2b] wasm32-wasi full test suite ==="
    ./.lin/bin/lin test --target wasm32-wasi --no-cache tests core std
    echo "=== [Tier 3] QEMU cross-arch core E2E (parallel) ==="
    t3_cmds=()
    for entry in "aarch64-linux:qemu-aarch64:/usr/aarch64-linux-gnu" "riscv64-linux:qemu-riscv64:/usr/riscv64-linux-gnu" "loongarch64-linux:qemu-loongarch64:/usr/loongarch64-linux-gnu"; do
    	IFS=':' read -r t q sys <<< "$entry"
    	if command -v "$q" >/dev/null 2>&1 || command -v "${q}-static" >/dev/null 2>&1; then
    		if [ -d "$sys" ]; then
    			t3_cmds+=("echo \"--- Tier 3 QEMU: $t ---\" && ./.lin/bin/lin test -j 2 --target \"$t\" --no-cache tests core/math core/simd core/mem core/bits core/sync std/sync std/strings std/serde std/json core/sort std/ffi")
    		else
    			t3_cmds+=("echo \"--- Tier 3 QEMU: $t ---\" && ./.lin/bin/lin test -j 2 --target \"$t\" --no-cache tests core/math core/simd core/mem core/bits core/sync std/sync std/strings std/serde std/json core/sort")
    		fi
    	else
    		echo "--- Tier 3 skip ($q not installed): $t ---"
    	fi
    done
    if [ "${#t3_cmds[@]}" -gt 0 ]; then run_pool 2 "${t3_cmds[@]}"; fi
    echo "=== [Tier 4] Mobile / multi-OS / bare-metal cross-build gate (parallel) ==="
    cat > .lin/tmp/cross_smoke.lin <<'LIN_EOF'
    import core.math
    import std.strings
    pub fun Main() {
    	let xs = List[I64].WithCapacity(8)
    	xs.Reserve(8)
    	let a = [1, 2, 3]
    	xs.AppendSlice(a[..])
    	xs.AppendAll(xs)
    	let s = (6.626e-34).ToString()
    	let r = math.Sqrt(1e-300) * 1e150
    	Println("ok len=" + xs.Len().ToString() + " f=" + s + " sq=" + r.ToString())
    }
    LIN_EOF
    cat > .lin/tmp/static_smoke.lin <<'LIN_EOF'
    @Export("lin_static_add")
    pub fun Add(a: I64, b: I64) -> I64 { a + b }
    LIN_EOF
    run_pool 4 \
    	"./.lin/bin/lin build --target aarch64-android --shared examples/mobile_lib -o .lin/tmp/libmobile_android.so" \
    	"./.lin/bin/lin build --target aarch64-ios --static examples/mobile_lib -o .lin/tmp/libmobile_ios.a" \
    	"./.lin/bin/lin build --target aarch64-ohos --shared examples/mobile_lib -o .lin/tmp/libmobile_ohos.so" \
    	"./.lin/bin/lin build --target x86_64-freebsd .lin/tmp/cross_smoke.lin -o .lin/tmp/smoke_freebsd" \
    	"./.lin/bin/lin build --target aarch64-macos .lin/tmp/cross_smoke.lin -o .lin/tmp/smoke_macos" \
    	"./.lin/bin/lin build --target aarch64-windows .lin/tmp/cross_smoke.lin -o .lin/tmp/smoke_win_arm64.exe" \
    	"./.lin/bin/lin build --target riscv32-none --bare examples/bare_riscv32 -o .lin/tmp/bare_rv32.elf" \
    	"./.lin/bin/lin build --target riscv64-none --bare examples/bare_riscv32 -o .lin/tmp/bare_rv64.elf" \
    	"./.lin/bin/lin build --target thumbv7em-none --bare examples/bare_riscv32 -o .lin/tmp/bare_cm4.elf" \
    	"./.lin/bin/lin build --target x86_64-uefi examples/uefi_hello -o .lin/tmp/uefi_x64.efi" \
    	"./.lin/bin/lin build --target aarch64-uefi examples/uefi_hello -o .lin/tmp/uefi_arm64.efi" \
    	"./.lin/bin/lin build --target riscv64-uefi examples/uefi_hello -o .lin/tmp/uefi_rv64.efi" \
    	"./.lin/bin/lin build --target loongarch64-uefi examples/uefi_hello -o .lin/tmp/uefi_la64.efi" \
    	"./.lin/bin/lin build --target x86_64-none tests/bare/bare64_kernel.lin -o .lin/tmp/bare64_x64.elf" \
    	"./.lin/bin/lin build --target aarch64-none tests/bare/bare64_kernel.lin -o .lin/tmp/bare64_arm64.elf" \
    	"./.lin/bin/lin build --target loongarch64-none tests/bare/bare64_kernel.lin -o .lin/tmp/bare64_la64.elf" \
        "./.lin/bin/lin build --target x86_64-none --bare --opt default tests/bare/bare64_qemu_smoke.lin -o .lin/tmp/bare64_smoke_x64.elf" \
        "./.lin/bin/lin build --target x86_64-none --bare --opt size tests/bare/bare64_qemu_smoke.lin -o .lin/tmp/bare64_smoke_x64_size.elf" \
        "./.lin/bin/lin build --target aarch64-none --bare --opt default tests/bare/bare64_qemu_smoke.lin -o .lin/tmp/bare64_smoke_arm64.elf" \
        "./.lin/bin/lin build --target aarch64-none --bare --opt size tests/bare/bare64_qemu_smoke.lin -o .lin/tmp/bare64_smoke_arm64_size.elf" \
    	"./.lin/bin/lin build --target riscv32-none --bare tests/bare/bare_e2e.lin -o .lin/tmp/bare_e2e_rv32.elf" \
    	"./.lin/bin/lin build --target riscv64-none --bare tests/bare/bare_e2e.lin -o .lin/tmp/bare_e2e_rv64.elf" \
    	"./.lin/bin/lin build --target thumbv7em-none --bare tests/bare/bare_e2e.lin -o .lin/tmp/bare_e2e_cm4.elf" \
    	"./.lin/bin/lin build --target x86_64-linux --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_x64.a" \
    	"./.lin/bin/lin build --target x86_64-windows --static .lin/tmp/static_smoke.lin -o .lin/tmp/smoke_win.lib" \
    	"./.lin/bin/lin build --target aarch64-ios --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_ios.a" \
    	"./.lin/bin/lin build --target aarch64-ohos --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_ohos.a" \
    	"./.lin/bin/lin build --target riscv64-linux --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_rv64.a" \
    	"./.lin/bin/lin build --target loongarch64-linux --static .lin/tmp/static_smoke.lin -o .lin/tmp/libsmoke_la64.a"
    run_pool 3 \
    	'if command -v qemu-system-riscv32 >/dev/null 2>&1; then echo "--- Tier 4 QEMU bare: riscv32-none ---"; timeout 15 qemu-system-riscv32 -M virt -bios none -nographic -kernel .lin/tmp/bare_e2e_rv32.elf; else echo "[skip] qemu-system-riscv32 not found"; fi' \
    	'if command -v qemu-system-riscv64 >/dev/null 2>&1; then echo "--- Tier 4 QEMU bare: riscv64-none ---"; timeout 15 qemu-system-riscv64 -M virt -bios none -nographic -kernel .lin/tmp/bare_e2e_rv64.elf; else echo "[skip] qemu-system-riscv64 not found"; fi' \
    	'if command -v qemu-system-arm >/dev/null 2>&1; then echo "--- Tier 4 QEMU bare: thumbv7em-none ---"; timeout 15 qemu-system-arm -M netduinoplus2 -nographic -semihosting-config enable=on,target=native -kernel .lin/tmp/bare_e2e_cm4.elf; echo BARE_CM4_OK; else echo "[skip] qemu-system-arm not found"; fi' \
        'if command -v qemu-system-x86_64 >/dev/null 2>&1; then echo "--- Tier 4 QEMU bare: x86_64-none ---"; timeout -k 1 2 qemu-system-x86_64 -M pc -cpu qemu64,+popcnt -m 128M -net none -nographic -no-reboot -monitor none -device isa-debug-exit,iobase=0xf4,iosize=0x04 -kernel .lin/tmp/bare64_smoke_x64.elf </dev/null >.lin/tmp/bare64_x64.log 2>&1 && grep -a -q "BARE64_X64_OK" .lin/tmp/bare64_x64.log && timeout -k 1 2 qemu-system-x86_64 -M pc -cpu qemu64,+popcnt -m 128M -net none -nographic -no-reboot -monitor none -device isa-debug-exit,iobase=0xf4,iosize=0x04 -kernel .lin/tmp/bare64_smoke_x64_size.elf </dev/null >.lin/tmp/bare64_x64_size.log 2>&1 && grep -a -q "BARE64_X64_OK" .lin/tmp/bare64_x64_size.log && echo BARE64_X64_OK; else echo "[skip] qemu-system-x86_64 not found"; fi' \
        'if command -v qemu-system-aarch64 >/dev/null 2>&1; then echo "--- Tier 4 QEMU bare: aarch64-none ---"; timeout -k 1 2 qemu-system-aarch64 -M virt -cpu cortex-a57 -m 128M -nographic -monitor none -semihosting-config enable=on,target=native -kernel .lin/tmp/bare64_smoke_arm64.elf </dev/null >.lin/tmp/bare64_arm64.log 2>&1 && grep -a -q "BARE64_ARM64_OK" .lin/tmp/bare64_arm64.log && timeout -k 1 2 qemu-system-aarch64 -M virt -cpu cortex-a57 -m 128M -nographic -monitor none -semihosting-config enable=on,target=native -kernel .lin/tmp/bare64_smoke_arm64_size.elf </dev/null >.lin/tmp/bare64_arm64_size.log 2>&1 && grep -a -q "BARE64_ARM64_OK" .lin/tmp/bare64_arm64_size.log && echo BARE64_ARM64_OK; else echo "[skip] qemu-system-aarch64 not found"; fi' \
    	'if command -v qemu-system-aarch64 >/dev/null 2>&1 && [ -f /usr/share/qemu-efi-aarch64/QEMU_EFI.fd ]; then echo "--- Tier 4 QEMU UEFI: aarch64-uefi ---"; rm -rf /tmp/lin_uefi_esp_arm64 && mkdir -p /tmp/lin_uefi_esp_arm64/EFI/BOOT && cp .lin/tmp/uefi_arm64.efi /tmp/lin_uefi_esp_arm64/EFI/BOOT/BOOTAA64.EFI; (timeout -k 2 10 qemu-system-aarch64 -M virt -cpu cortex-a57 -m 256M -nographic -monitor none -bios /usr/share/qemu-efi-aarch64/QEMU_EFI.fd -drive file=fat:rw:/tmp/lin_uefi_esp_arm64,format=raw -net none </dev/null >/tmp/lin_uefi_arm64.log 2>&1 || true); grep -a -q "Hello from Lin UEFI!" /tmp/lin_uefi_arm64.log && echo UEFI_ARM64_OK; else echo "[skip] qemu-system-aarch64 / QEMU_EFI.fd not found"; fi' \
    	'OVMF_FW=""; if [ -f /usr/share/ovmf/OVMF.fd ]; then OVMF_FW=/usr/share/ovmf/OVMF.fd; elif [ -f /usr/share/OVMF/OVMF_CODE.fd ]; then OVMF_FW=/usr/share/OVMF/OVMF_CODE.fd; fi; if command -v qemu-system-x86_64 >/dev/null 2>&1 && [ -n "$OVMF_FW" ]; then echo "--- Tier 4 QEMU UEFI: x86_64-uefi ---"; rm -rf /tmp/lin_uefi_esp_x64 && mkdir -p /tmp/lin_uefi_esp_x64/EFI/BOOT && cp .lin/tmp/uefi_x64.efi /tmp/lin_uefi_esp_x64/EFI/BOOT/BOOTX64.EFI; (timeout -k 2 10 qemu-system-x86_64 -m 256M -nographic -monitor none -bios "$OVMF_FW" -drive file=fat:rw:/tmp/lin_uefi_esp_x64,format=raw -net none </dev/null >/tmp/lin_uefi_x64.log 2>&1 || true); grep -a -q "Hello from Lin UEFI!" /tmp/lin_uefi_x64.log && echo UEFI_X64_OK; else echo "[skip] qemu-system-x86_64 / OVMF.fd not found"; fi' \
    	'if command -v qemu-system-riscv64 >/dev/null 2>&1 && [ -f /usr/share/qemu-efi-riscv64/RISCV_VIRT_CODE.fd ]; then echo "--- Tier 4 QEMU UEFI: riscv64-uefi ---"; rm -rf /tmp/lin_uefi_esp_rv64 && mkdir -p /tmp/lin_uefi_esp_rv64/EFI/BOOT && cp .lin/tmp/uefi_rv64.efi /tmp/lin_uefi_esp_rv64/EFI/BOOT/BOOTRISCV64.EFI; (timeout -k 2 15 qemu-system-riscv64 -M virt -m 256M -nographic -monitor none -drive if=pflash,format=raw,unit=0,file=/usr/share/qemu-efi-riscv64/RISCV_VIRT_CODE.fd,readonly=on -drive if=none,id=hd0,file=fat:rw:/tmp/lin_uefi_esp_rv64,format=raw -device virtio-blk-device,drive=hd0 -net none </dev/null >/tmp/lin_uefi_rv64.log 2>&1 || true); grep -a -q "Hello from Lin UEFI!" /tmp/lin_uefi_rv64.log && echo UEFI_RV64_OK; else echo "[skip] qemu-system-riscv64 / RISCV_VIRT_CODE.fd not found"; fi' \
    	'if command -v qemu-system-loongarch64 >/dev/null 2>&1 && [ -f /usr/share/qemu-efi-loongarch64/QEMU_EFI.fd ]; then echo "--- Tier 4 QEMU UEFI: loongarch64-uefi ---"; rm -rf /tmp/lin_uefi_esp_la64 && mkdir -p /tmp/lin_uefi_esp_la64/EFI/BOOT && cp .lin/tmp/uefi_la64.efi /tmp/lin_uefi_esp_la64/EFI/BOOT/BOOTLOONGARCH64.EFI; (timeout -k 2 15 qemu-system-loongarch64 -M virt -m 1G -nographic -monitor none -bios /usr/share/qemu-efi-loongarch64/QEMU_EFI.fd -drive file=fat:rw:/tmp/lin_uefi_esp_la64,format=raw -net none </dev/null >/tmp/lin_uefi_la64.log 2>&1 || true); grep -a -q "Hello from Lin UEFI!" /tmp/lin_uefi_la64.log && echo UEFI_LA64_OK; else echo "[skip] qemu-system-loongarch64 / QEMU_EFI.fd not found"; fi'
    echo "=== ALL PLATFORM TESTS PASSED ==="

# 打包 .vsix 并通过编辑器 CLI 安装扩展（默认 code，可传 cursor / code-insiders 等）
[windows]
install-vscode editor="code": (package-vscode "" ".lin/tmp")
    $ErrorActionPreference = 'Stop'; \
    $legacy = Join-Path $env:USERPROFILE '.vscode\extensions\lin-lang'; \
    if (Test-Path $legacy) { cmd /c rmdir "$legacy" 2>$null; if (Test-Path $legacy) { Remove-Item -Recurse -Force $legacy } }; \
    $pkgVer = node -e "console.log(JSON.parse(require('fs').readFileSync('editors/vscode/package.json','utf8')).version)"; \
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    $vsix = (Resolve-Path ".lin\tmp\lin-$pkgVer-vscode.vsix").Path; \
    & '{{editor}}' --install-extension $vsix --force; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
install-vscode editor="code": (package-vscode "" ".lin/tmp")
    #!/usr/bin/env sh
    set -eu
    legacy="$HOME/.vscode/extensions/lin-lang"
    if [ -L "$legacy" ] || [ -e "$legacy" ]; then rm -rf "$legacy"; fi
    pkg_ver="$(node -e 'console.log(JSON.parse(require("fs").readFileSync("editors/vscode/package.json","utf8")).version)')"
    vsix="$(pwd)/.lin/tmp/lin-${pkg_ver}-vscode.vsix"
    "{{editor}}" --install-extension "$vsix" --force

# 通过编辑器 CLI 卸载 Lin 扩展（默认 code，可传 cursor / code-insiders 等）
[windows]
uninstall-vscode editor="code":
    $legacy = Join-Path $env:USERPROFILE '.vscode\extensions\lin-lang'; \
    if (Test-Path $legacy) { cmd /c rmdir "$legacy" 2>$null; if (Test-Path $legacy) { Remove-Item -Recurse -Force $legacy } }; \
    & '{{editor}}' --uninstall-extension lin-lang.lin-lang; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
uninstall-vscode editor="code":
    #!/usr/bin/env sh
    set -eu
    legacy="$HOME/.vscode/extensions/lin-lang"
    if [ -L "$legacy" ] || [ -e "$legacy" ]; then rm -rf "$legacy"; fi
    "{{editor}}" --uninstall-extension lin-lang.lin-lang

# 将 editors/vscode 打包为可安装的 .vsix 扩展包（默认输出到 .lin/bin/）
[windows]
package-vscode version="" out_dir=".lin/bin":
    $ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force -Path .lin\tmp, '{{out_dir}}' | Out-Null; \
    $stage = Join-Path (Resolve-Path .lin\tmp).Path 'vsix_stage'; if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }; \
    New-Item -ItemType Directory -Force -Path $stage | Out-Null; Copy-Item 'editors\vscode\*' $stage -Recurse -Force; Copy-Item 'LICENSE' (Join-Path $stage 'LICENSE') -Force; \
    $outAbs = (Resolve-Path '{{out_dir}}').Path; \
    $pkgVer = node -e "const fs=require('fs'),p=require('path');const f=p.join(process.argv[1],'package.json');const d=JSON.parse(fs.readFileSync(f,'utf8'));const v=process.argv[2];if(v){const m=v.match(/^\d+\.\d+\.\d+/);if(m)d.version=m[0];fs.writeFileSync(f,JSON.stringify(d,null,2)+'\n');}console.log(v||d.version);" "$stage" "{{version}}"; \
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    $outFile = Join-Path $outAbs ("lin-$pkgVer-vscode.vsix"); Push-Location $stage; \
    try { npx --yes @vscode/vsce package --out $outFile; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } } finally { Pop-Location; Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue }; \
    Write-Output "Packaged VS Code extension: $outFile"

[unix]
package-vscode version="" out_dir=".lin/bin":
    #!/usr/bin/env sh
    set -eu
    mkdir -p .lin/tmp "{{out_dir}}"
    stage="$(pwd)/.lin/tmp/vsix_stage"; rm -rf "$stage"; mkdir -p "$stage"
    cp -r editors/vscode/. "$stage/"; cp LICENSE "$stage/LICENSE"
    out_abs="$(cd "{{out_dir}}" && pwd)"
    pkg_ver="$(node -e 'const fs=require("fs"),p=require("path");const f=p.join(process.argv[1],"package.json");const d=JSON.parse(fs.readFileSync(f,"utf8"));const v=process.argv[2];if(v){const m=v.match(/^[0-9]+\.[0-9]+\.[0-9]+/);if(m)d.version=m[0];fs.writeFileSync(f,JSON.stringify(d,null,2)+"\n");}console.log(v||d.version);' "$stage" "{{version}}")"
    out_file="${out_abs}/lin-${pkg_ver}-vscode.vsix"
    (cd "$stage" && npx --yes @vscode/vsce package --out "$out_file")
    rm -rf "$stage"
    echo "Packaged VS Code extension: $out_file"

# 将自举 Lin 编译器直接编译为无服务器浏览器 Playground 使用的 site/lin-compiler.wasm 与 site/vfs.json
build-playground-wasm: build
    {{lin}} build --target wasm32-none compiler -o site/lin-compiler.wasm
    node -e "const fs=require('fs'),path=require('path');const rt=['runtime/types.lin','runtime/containers.lin','runtime/strings.lin','runtime/wasm/wasm_shim.lin'];const excludeDirs=new Set(['core/arch','core/mmio','std/ffi','std/fs','std/gen','std/hot','std/http','std/net','std/os','std/process','std/runtime','std/sync','std/tls']);const skip=/(_test|_windows|_unix|_js|_os)\.lin$/;const vfs={};for(const p of rt){vfs[p]=fs.readFileSync(p,'utf8').replace(/\r/g,'');}for(const root of ['core','std']){for(const ent of fs.readdirSync(root,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){if(!ent.isDirectory())continue;const d=root+'/'+ent.name;if(excludeDirs.has(d))continue;for(const f of fs.readdirSync(d).sort()){if(!f.endsWith('.lin')||skip.test(f))continue;const p=d+'/'+f;vfs[p]=fs.readFileSync(p,'utf8').replace(/\r/g,'');}}}fs.writeFileSync('site/vfs.json',JSON.stringify(vfs),'utf8');console.log('built site/vfs.json ('+Object.keys(vfs).length+' files)');"

# 检查双语手册、Tour、规范索引和浏览器示例。编译器或库有变化时先运行 just build-playground-wasm。
check-site:
    node tests/site_examples.mjs

# 校验版本单一真相源一致性；传入目标发布版本时同时校验发布门禁（正式版校验 VS Code 插件；官网 site/site.js 仅在 Draft 发布后由 release-post 更新，避免 404 窗口）
[script("node")]
release-check $ver="":
    const fs = require("node:fs");
    const semverRe = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?$/;
    const read = p => fs.readFileSync(p, "utf8");
    const mustMatch = (path, re, label) => {
      const m = read(path).match(re);
      if (!m) { console.error(`error: failed to parse ${label} from ${path}`); process.exit(1); }
      return m[1];
    };
    const tomlVer = mustMatch("compiler/lin.toml", /^version\s*=\s*"([^"]+)"/m, "version");
    const linVer = mustMatch("compiler/manifest/workspace.lin", /^pub const LIN_VERSION:\s*String\s*=\s*"([^"]+)"/m, "LIN_VERSION");
    const vscodeVer = JSON.parse(read("editors/vscode/package.json")).version;
    const siteVer = mustMatch("site/site.js", /^export const release\s*=\s*"([^"]+)";/m, "release");
    const errs = [];
    if (!semverRe.test(tomlVer)) errs.push(`compiler/lin.toml version is not strict SemVer: ${tomlVer}`);
    if (!semverRe.test(linVer)) errs.push(`compiler/manifest/workspace.lin LIN_VERSION is not strict SemVer: ${linVer}`);
    if (tomlVer !== linVer) errs.push(`version mismatch: compiler/lin.toml (${tomlVer}) != compiler/manifest/workspace.lin (${linVer})`);
    if (!semverRe.test(siteVer) || siteVer.includes("-")) errs.push(`site/site.js release must always be a valid stable SemVer, got: ${siteVer}`);
    const target = (process.env.ver || "").trim();
    if (target) {
      if (!semverRe.test(target)) errs.push(`target version is not strict SemVer: ${target}`);
      if (target.endsWith("-dev")) errs.push(`target release version must not end with -dev: ${target}`);
      if (tomlVer !== target) errs.push(`compiler/lin.toml (${tomlVer}) != target (${target})`);
      if (linVer !== target) errs.push(`compiler/manifest/workspace.lin (${linVer}) != target (${target})`);
      if (!target.includes("-") && vscodeVer !== target) {
        errs.push(`editors/vscode/package.json (${vscodeVer}) != target (${target})`);
      }
    }
    if (errs.length > 0) {
      for (const e of errs) console.error(`error: ${e}`);
      process.exit(1);
    }
    const mode = target ? (target.includes("-") ? `prerelease ${target}` : `stable ${target}`) : `dev (${tomlVer})`;
    console.log(`release-check OK [${mode}]: compiler=${tomlVer}, vscode=${vscodeVer}, site=${siteVer}`);

# 发版准备：同步更新待打包的版本号（site/site.js 延后至 Draft 发布后由 release-post 更新，避免官网下载 404）
[script("node")]
release-prep $ver:
    const fs = require("node:fs");
    const semverRe = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?$/;
    const target = (process.env.ver || "").trim();
    if (!target || !semverRe.test(target)) {
      console.error(`error: invalid SemVer release version: ${target || "(empty)"}`);
      process.exit(1);
    }
    if (target.endsWith("-dev")) {
      console.error(`error: release version must not end with -dev: ${target}`);
      process.exit(1);
    }
    const replaceOne = (path, re, replacement) => {
      const src = fs.readFileSync(path, "utf8");
      if (!re.test(src)) { console.error(`error: pattern not found in ${path}`); process.exit(1); }
      const out = src.replace(re, replacement).replace(/\r\n/g, "\n");
      fs.writeFileSync(path, out, "utf8");
    };
    const isPre = target.includes("-");
    replaceOne("compiler/lin.toml", /^version\s*=\s*"[^"]+"/m, `version = "${target}"`);
    replaceOne("compiler/manifest/workspace.lin", /^pub const LIN_VERSION:\s*String\s*=\s*"[^"]+"/m, `pub const LIN_VERSION: String = "${target}"`);
    if (isPre) {
      console.log(`Updated compiler/lin.toml and compiler/manifest/workspace.lin to ${target} (prerelease).`);
      console.log("Skipped editors/vscode/package.json and site/site.js (kept on latest stable release).");
    } else {
      const pkgPath = "editors/vscode/package.json";
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      pkg.version = target;
      fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
      console.log(`Updated compiler/lin.toml, compiler/manifest/workspace.lin, and editors/vscode/package.json to ${target}.`);
      console.log("Note: site/site.js will be updated by 'just release-post' after the Draft Release is published (prevents 404 window).");
    }
    console.log("");
    console.log("Next checklist:");
    console.log(`  1. Review docs/spec.md, docs/spec.en.md, docs/roadmap.md${isPre ? "" : ", editors/vscode/CHANGELOG.md"}`);
    console.log("  2. Run: just test-all");
    console.log(`  3. Commit: git commit -m "chore(release): 发布 ${target}"`);
    console.log(`  4. Tag & push: git tag ${target} && git push origin main && git push origin ${target}`);
    console.log(`  5. Review Draft Release in GitHub using .github/${isPre ? "prerelease" : "release"}-notes-template.md, then click Publish`);
    console.log(`  6. After Publish: run 'just release-post <next-dev>${isPre ? "" : " " + target}'`);

# 发版后收尾：切回下一轮 X.Y.Z-dev；正式版发布后传入已上线版本号同步更新 site/site.js
[script("node")]
release-post $next_dev $published_stable="":
    const fs = require("node:fs");
    const devRe = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-dev$/;
    const stableRe = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
    const target = (process.env.next_dev || "").trim();
    const stable = (process.env.published_stable || "").trim();
    if (!target || !devRe.test(target)) {
      console.error(`error: next dev version must match X.Y.Z-dev, got: ${target || "(empty)"}`);
      process.exit(1);
    }
    if (stable && !stableRe.test(stable)) {
      console.error(`error: published stable version must match X.Y.Z (no prerelease suffix), got: ${stable}`);
      process.exit(1);
    }
    const replaceOne = (path, re, replacement) => {
      const src = fs.readFileSync(path, "utf8");
      if (!re.test(src)) { console.error(`error: pattern not found in ${path}`); process.exit(1); }
      const out = src.replace(re, replacement).replace(/\r\n/g, "\n");
      fs.writeFileSync(path, out, "utf8");
    };
    replaceOne("compiler/lin.toml", /^version\s*=\s*"[^"]+"/m, `version = "${target}"`);
    replaceOne("compiler/manifest/workspace.lin", /^pub const LIN_VERSION:\s*String\s*=\s*"[^"]+"/m, `pub const LIN_VERSION: String = "${target}"`);
    if (stable) {
      replaceOne("site/site.js", /^export const release\s*=\s*"[^"]+";/m, `export const release = "${stable}";`);
      console.log(`Updated compiler/lin.toml and compiler/manifest/workspace.lin to ${target}, and site/site.js to ${stable}.`);
    } else {
      console.log(`Updated compiler/lin.toml and compiler/manifest/workspace.lin to ${target}.`);
    }
    console.log("Next steps:");
    console.log(`  1. Commit: git commit -m "chore(release): ${stable ? "更新官网至 " + stable + " 并" : ""}进入 ${target}"`);
    console.log("  2. Optional (decoupled from compiler releases): run 'just bump-stage0' when a newer bootstrap snapshot is desired.");

# 预览官网，传入包索引目录可联调两个 Pages 站点（just preview-site 8080 ../packages）。
[script("node")]
preview-site $port="8080" $index_dir="":
    const http = require("node:http");
    const fs = require("node:fs");
    const path = require("node:path");
    const root = path.resolve("site");
    const port = Number(process.env.port);
    const registry = process.env.index_dir && path.resolve(process.env.index_dir);
    const registryFiles = new Set(["index.html", "index.js", "index.css", "parcels.png", "index.json", "config.json"]);
    if (registry) {
      const catalog = JSON.parse(fs.readFileSync(path.join(registry, "index.json"), "utf8"));
      for (const pkg of catalog.packages) {
        if (/^[a-z0-9_-]+\/[a-z0-9_-]+$/.test(pkg.name)) registryFiles.add(pkg.name);
      }
    }
    const types = {
      ".html": "text/html", ".css": "text/css", ".js": "text/javascript",
      ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml",
      ".jpg": "image/jpeg", ".png": "image/png", ".sh": "text/plain", ".ps1": "text/plain"
    };
    http.createServer((req, res) => {
      const url = new URL(req.url, "http://localhost");
      const portal = url.pathname.startsWith("/packages/");
      if (portal && !registry) {
        res.writeHead(302, { Location: "https://{{lin_org}}.github.io" + url.pathname + url.search }).end();
        return;
      }
      const base = portal ? registry : root;
      const name = url.pathname.replace(/^\/(?:(?:lin|packages)\/)?/, "") + (url.pathname.endsWith("/") ? "index.html" : "");
      const file = path.join(base, name);
      if ((portal && !registryFiles.has(name)) || !file.startsWith(base + path.sep) ||
          !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        res.writeHead(404).end("Not found");
        return;
      }
      const type = types[path.extname(file)] || "text/plain; charset=utf-8";
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
      fs.createReadStream(file).pipe(res);
    }).listen(port, "127.0.0.1", () => {
      console.log("Lin site preview: http://localhost:" + port + "/lin/");
      if (registry) console.log("Lin packages: http://localhost:" + port + "/packages/");
    });
