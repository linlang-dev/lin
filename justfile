set windows-shell := ["powershell.exe", "-NoLogo", "-Command"]

lin_org := "linlang-dev"
bootstrap_ver := "0.14.0"
bootstrap_base_url := "https://github.com/" + lin_org + "/lin/releases/download/" + bootstrap_ver
bootstrap_sha_win_x64 := "c7fa44d5084a355ce7f1d8222abfa016d5e2e560ae0553d3a2c8bdfe5fdd813c"
bootstrap_sha_win_arm64 := "810f41b0e395c90faf607e73fc2c2e197e708ad096603e20bf0617cb7f706d8f"
bootstrap_sha_linux_x64 := "ff920527274bfcd607365d0069544c0604a48e48a5d74bc6b18c6de251ce2c49"
bootstrap_sha_linux_arm64 := "b5e127533791260aa52db7b07ac1fac9cf4e9b90aeb213008bcdb4b2d4a9999d"
bootstrap_sha_linux_rv64 := "a136ec35061090866363ab80d1043fab57b80e29c661e6828d2eb72359857ebb"
bootstrap_sha_linux_la64 := "094ede8da7507b0c7fa2d8213f5e7312adbb26b84920f67e145250a03aa89a0c"
bootstrap_sha_macos_arm64 := "f1c60746ce8b4256af58739b8283512af372dd151313a60dd1b6150ca3ef7abf"

lin := if os() == "windows" { "./.lin/bin/lin.exe" } else { "./.lin/bin/lin" }
export TMP := join(justfile_directory(), ".lin", "tmp")
export TEMP := join(justfile_directory(), ".lin", "tmp")

default:
    @just --list

# 提交前终检与 CI 门禁：零外部工具链自举不动点校验（stage1 == stage2）+ stage2 全量测试
check: bootstrap

[windows]
_ensure-bin:
    @New-Item -ItemType Directory -Force -Path .lin\tmp | Out-Null; \
    if (-not (Test-Path .lin\bin\lin.exe)) { just build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }

[unix]
_ensure-bin:
    @mkdir -p .lin/tmp
    @[ -x ./.lin/bin/lin ] || just build

# 获取并校验用于冷启动的官方 stage0 原生编译器（缓存于 .lin/bootstrap/，支持 LIN_STAGE0 离线覆盖）
[windows]
stage0:
    $ErrorActionPreference = 'Stop'; \
    $ver = '{{bootstrap_ver}}'; $dir = ".lin\bootstrap\$ver"; $bin = "$dir\lin.exe"; \
    if ($env:LIN_STAGE0 -and (Test-Path $env:LIN_STAGE0)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null; Copy-Item $env:LIN_STAGE0 $bin -Force; exit 0 }; \
    if (Test-Path $bin) { exit 0 }; \
    New-Item -ItemType Directory -Force -Path $dir, .lin\tmp | Out-Null; \
    $isArm64 = ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString() -eq 'Arm64'); \
    $pkg = if ($isArm64) { "lin-$ver-windows-aarch64" } else { "lin-$ver-windows-x86_64" }; \
    $expected = if ($isArm64) { '{{bootstrap_sha_win_arm64}}' } else { '{{bootstrap_sha_win_x64}}' }; \
    $zip = ".lin\tmp\$pkg.zip"; $url = "{{bootstrap_base_url}}/$pkg.zip"; \
    Write-Output "Downloading stage0: $url"; Invoke-WebRequest -Uri $url -OutFile $zip; \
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
    New-Item -ItemType Directory -Force -Path .lin\tmp, .lin\bin | Out-Null; \
    if (Test-Path .lin\bin\lin.exe.old) { Remove-Item .lin\bin\lin.exe.old -Force -ErrorAction SilentlyContinue }; \
    if (Test-Path .lin\bin\lin.exe) { Move-Item .lin\bin\lin.exe .lin\bin\lin.exe.old -Force -ErrorAction SilentlyContinue }; \
    & ".lin\bootstrap\{{bootstrap_ver}}\lin.exe" build compiler -o .lin/bin/lin.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
build: stage0
    mkdir -p .lin/tmp .lin/bin
    ./.lin/bootstrap/{{bootstrap_ver}}/lin build compiler -o .lin/bin/lin

# 运行测试（默认复用已构建的 .lin/bin/lin 并透传参数，如 `just test std`；改动 compiler 后执行 `just build test`）
test *args="": _ensure-bin
    {{lin}} test {{args}}

# 运行基准测试（默认复用 .lin/bin/lin 并透传参数，如 `just bench compiler --format md`）
bench *args="": _ensure-bin
    {{lin}} bench {{args}}

# 运行指定 .lin 文件或目录（若已存在 .lin/bin/lin 则直接复用；改动 compiler 后请先执行 just build）
run target: _ensure-bin
    {{lin}} run {{target}}

# 格式化指定 .lin 文件（若已存在 .lin/bin/lin 则直接复用）
fmt file: _ensure-bin
    {{lin}} fmt -w {{file}}

# 生成官网与离线 API 文档（core + std -> site/docs/）
docs: _ensure-bin
    {{lin}} doc core std --format html --home-url ../index.html -o site/docs

# 纯 Native 自举不动点校验（零外部 gcc/linker）：stage1 == stage2 且通过 lin test
[windows]
bootstrap: build
    $ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force -Path .lin\tmp, .lin\bin | Out-Null; \
    & .\.lin\bin\lin.exe build compiler --no-cache -o .lin/bin/lin-native-stage1.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    & .\.lin\bin\lin-native-stage1.exe build compiler --no-cache -o .lin/bin/lin-native-stage2.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    $sha = [System.Security.Cryptography.SHA256]::Create(); \
    $h1 = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Resolve-Path .lin/bin/lin-native-stage1.exe).Path))).Replace('-', ''); \
    $h2 = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Resolve-Path .lin/bin/lin-native-stage2.exe).Path))).Replace('-', ''); \
    Write-Output "stage1 SHA256: $h1"; Write-Output "stage2 SHA256: $h2"; \
    if ($h1.Length -ne 64 -or $h1 -ne $h2) { throw "native bootstrap fixed-point mismatch (stage1=$h1 != stage2=$h2)!" }; \
    & .\.lin\bin\lin-native-stage2.exe test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; \
    Write-Output 'Native bootstrap fixed-point OK (lin-native-stage1.exe == lin-native-stage2.exe)'

[unix]
bootstrap: build
    #!/usr/bin/env sh
    set -eu
    ./.lin/bin/lin build compiler --no-cache -o .lin/bin/lin-native-stage1
    ./.lin/bin/lin-native-stage1 build compiler --no-cache -o .lin/bin/lin-native-stage2
    if command -v sha256sum >/dev/null 2>&1; then
        h1=$(sha256sum .lin/bin/lin-native-stage1 | awk '{print $1}')
        h2=$(sha256sum .lin/bin/lin-native-stage2 | awk '{print $1}')
    else
        h1=$(shasum -a 256 .lin/bin/lin-native-stage1 | awk '{print $1}')
        h2=$(shasum -a 256 .lin/bin/lin-native-stage2 | awk '{print $1}')
    fi
    echo "stage1 SHA256: $h1"; echo "stage2 SHA256: $h2"
    if [ -z "$h1" ] || [ "$h1" != "$h2" ]; then echo "native bootstrap fixed-point mismatch (stage1=$h1 != stage2=$h2)!" >&2; exit 1; fi
    ./.lin/bin/lin-native-stage2 test
    echo 'Native bootstrap fixed-point OK (lin-native-stage1 == lin-native-stage2)'

# 将 editors/vscode 以软链/Junction 方式安装到本地 VS Code 扩展目录（可传自定义扩展目录）
[windows]
install-vscode ext_dir="": build
    $base = if ('{{ext_dir}}' -ne '') { '{{ext_dir}}' } else { Join-Path $env:USERPROFILE '.vscode\extensions' }; \
    New-Item -ItemType Directory -Force -Path $base | Out-Null; $dst = Join-Path $base 'lin-lang'; \
    if (Test-Path $dst) { cmd /c rmdir "$dst" 2>$null; if (Test-Path $dst) { Remove-Item -Recurse -Force $dst } }; \
    $src = (Resolve-Path 'editors\vscode').Path; New-Item -ItemType Junction -Path $dst -Target $src | Out-Null; \
    Write-Output "Installed Lin VS Code extension: $dst -> $src"

[unix]
install-vscode ext_dir="": build
    base="{{ext_dir}}"; [ -z "$base" ] && base="$HOME/.vscode/extensions"; mkdir -p "$base"; dst="$base/lin-lang"; rm -rf "$dst"; src="$(pwd)/editors/vscode"; ln -s "$src" "$dst"; echo "Installed Lin VS Code extension: $dst -> $src"

# 卸载本地 VS Code 扩展目录中的 lin-lang 链接
[windows]
uninstall-vscode ext_dir="":
    $base = if ('{{ext_dir}}' -ne '') { '{{ext_dir}}' } else { Join-Path $env:USERPROFILE '.vscode\extensions' }; \
    $dst = Join-Path $base 'lin-lang'; \
    if (Test-Path $dst) { cmd /c rmdir "$dst" 2>$null; if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }; Write-Output "Removed $dst" } else { Write-Output "Not installed: $dst" }

[unix]
uninstall-vscode ext_dir="":
    base="{{ext_dir}}"; [ -z "$base" ] && base="$HOME/.vscode/extensions"; dst="$base/lin-lang"; if [ -L "$dst" ] || [ -e "$dst" ]; then rm -rf "$dst"; echo "Removed $dst"; else echo "Not installed: $dst"; fi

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

# 将 editors/intellij 打包为 JetBrains 插件 zip（默认输出到 .lin/bin/，版本可由 tag 覆盖）
[windows]
package-intellij version="" out_dir=".lin/bin":
    $ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force -Path '{{out_dir}}' | Out-Null; \
    $outAbs = (Resolve-Path '{{out_dir}}').Path; \
    $ver = '{{version}}'; $gradleArgs = @('buildPlugin', '--no-daemon'); \
    if ($ver -match '^\d+\.\d+\.\d+') { $ver = $Matches[0]; $gradleArgs += "-PpluginVersion=$ver" } else { $ver = '' }; \
    Push-Location 'editors\intellij'; try { & .\gradlew.bat @gradleArgs; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } } finally { Pop-Location }; \
    $zip = Get-ChildItem 'editors\intellij\build\distributions\*.zip' | Select-Object -First 1; \
    $pkgVer = if ($ver -ne '') { $ver } else { ($zip.BaseName -replace '^Lin-', '') }; \
    $outFile = Join-Path $outAbs ("lin-$pkgVer-intellij.zip"); Copy-Item $zip.FullName $outFile -Force; \
    Write-Output "Packaged IntelliJ plugin: $outFile"

[unix]
package-intellij version="" out_dir=".lin/bin":
    #!/usr/bin/env sh
    set -eu
    mkdir -p "{{out_dir}}"
    out_abs="$(cd "{{out_dir}}" && pwd)"
    ver="$(printf '%s' "{{version}}" | sed -n 's/^\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\).*/\1/p')"
    if [ -n "$ver" ]; then
        (cd editors/intellij && ./gradlew buildPlugin --no-daemon "-PpluginVersion=$ver")
    else
        (cd editors/intellij && ./gradlew buildPlugin --no-daemon)
    fi
    zip="$(ls editors/intellij/build/distributions/*.zip | head -n 1)"
    pkg_ver="${ver:-$(basename "$zip" .zip | sed 's/^Lin-//')}"
    out_file="${out_abs}/lin-${pkg_ver}-intellij.zip"
    cp "$zip" "$out_file"
    echo "Packaged IntelliJ plugin: $out_file"

# 将自举 Lin 编译器直接编译为无服务器浏览器 Playground 使用的 site/lin-compiler.wasm 与 site/vfs.json
build-playground-wasm: build
    {{lin}} build --target wasm32-none compiler -o site/lin-compiler.wasm
    node -e "const fs=require('fs');const paths=['runtime/types.lin','runtime/containers.lin','runtime/strings.lin','runtime/wasm/wasm_shim.lin','core/atomic/atomic.lin','std/ffi/ffi.lin','std/strings/strings.lin','std/json/json.lin','std/path/path.lin'];const vfs={};for(const p of paths){vfs[p]=fs.readFileSync(p,'utf8').replace(/\r/g,'');}fs.writeFileSync('site/vfs.json',JSON.stringify(vfs),'utf8');console.log('built site/vfs.json ('+paths.length+' files)');"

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
