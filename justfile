set windows-shell := ["powershell.exe", "-NoLogo", "-Command"]

bootstrap_ver := "0.3.1"
bootstrap_base_url := "https://github.com/mogud/lin/releases/download/" + bootstrap_ver
bootstrap_sha_win_x64 := "f7b06960717a7c5779f8278c3d2d65b9d2f55211478973610cd585eef900e622"
bootstrap_sha_linux_x64 := "da92fb1219cdc1ab3294cb7379aef5f75fd3e00c43f996ce72ad5f2b0ac0e3da"
bootstrap_sha_macos_arm64 := "9ef4fed9cd009cd3f5110dcb0c86a13917d69777cd559a5a786fc5651288dc98"

default:
    @just --list

# 提交前终检与 CI 门禁：零外部工具链真自举不动点校验（stage1 == stage2）+ stage2 全量测试
check: bootstrap

# 获取并校验用于冷启动的官方 stage0 原生编译器（缓存于 .lin/bootstrap/，支持 LIN_STAGE0 离线覆盖）
[windows]
stage0:
    $ErrorActionPreference = 'Stop'; $ver = '{{bootstrap_ver}}'; $dir = ".lin\bootstrap\$ver"; $bin = "$dir\lin.exe"; if ($env:LIN_STAGE0 -and (Test-Path $env:LIN_STAGE0)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null; Copy-Item $env:LIN_STAGE0 $bin -Force; exit 0 }; if (Test-Path $bin) { exit 0 }; New-Item -ItemType Directory -Force -Path $dir, .lin\tmp | Out-Null; $pkg = "lin-$ver-windows-x86_64"; $zip = ".lin\tmp\$pkg.zip"; $url = "{{bootstrap_base_url}}/$pkg.zip"; Write-Output "Downloading stage0: $url"; Invoke-WebRequest -Uri $url -OutFile $zip; $sha = [System.Security.Cryptography.SHA256]::Create(); $actual = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Resolve-Path $zip).Path))).Replace('-', '').ToLower(); $expected = '{{bootstrap_sha_win_x64}}'; if ($actual -ne $expected) { Remove-Item $zip -Force -ErrorAction SilentlyContinue; throw "stage0 SHA256 mismatch: expected $expected, got $actual" }; $ext = (Resolve-Path .lin\tmp).Path + "\stage0_extract"; if (Test-Path $ext) { Remove-Item -Recurse -Force $ext }; Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path $zip).Path, $ext); Copy-Item "$ext\$pkg\bin\lin.exe" $bin -Force; Remove-Item -Recurse -Force $ext, $zip -ErrorAction SilentlyContinue; Write-Output "Installed verified stage0: $bin"

[unix]
stage0:
    #!/usr/bin/env sh
    set -eu
    ver="{{bootstrap_ver}}"
    dir=".lin/bootstrap/${ver}"
    bin="${dir}/lin"
    if [ -n "${LIN_STAGE0:-}" ] && [ -x "${LIN_STAGE0}" ]; then
        mkdir -p "${dir}"
        cp "${LIN_STAGE0}" "${bin}"
        chmod +x "${bin}"
        exit 0
    fi
    if [ -x "${bin}" ]; then
        exit 0
    fi
    os="$(uname -s)"
    arch="$(uname -m)"
    if [ "${os}" = "Linux" ] && [ "${arch}" = "x86_64" ]; then
        pkg="lin-${ver}-linux-x86_64"
        expected="{{bootstrap_sha_linux_x64}}"
    elif [ "${os}" = "Darwin" ] && [ "${arch}" = "arm64" ]; then
        pkg="lin-${ver}-macos-aarch64"
        expected="{{bootstrap_sha_macos_arm64}}"
    else
        echo "error: no prebuilt stage0 for ${os}/${arch}; set LIN_STAGE0=/path/to/lin" >&2
        exit 1
    fi
    mkdir -p "${dir}" .lin/tmp
    tgz=".lin/tmp/${pkg}.tar.gz"
    url="{{bootstrap_base_url}}/${pkg}.tar.gz"
    echo "Downloading stage0: ${url}"
    curl -fsSL -o "${tgz}" "${url}"
    if command -v sha256sum >/dev/null 2>&1; then
        actual="$(sha256sum "${tgz}" | awk '{print $1}')"
    else
        actual="$(shasum -a 256 "${tgz}" | awk '{print $1}')"
    fi
    if [ "${actual}" != "${expected}" ]; then
        rm -f "${tgz}"
        echo "stage0 SHA256 mismatch: expected ${expected}, got ${actual}" >&2
        exit 1
    fi
    ext=".lin/tmp/stage0_extract"
    rm -rf "${ext}"
    mkdir -p "${ext}"
    tar -C "${ext}" -xzf "${tgz}"
    cp "${ext}/${pkg}/bin/lin" "${bin}"
    chmod +x "${bin}"
    rm -rf "${ext}" "${tgz}"
    echo "Installed verified stage0: ${bin}"

# 使用 stage0 原生编译器零外部工具链构建当前最新的纯 Lin 编译器
[windows]
build: stage0
    New-Item -ItemType Directory -Force -Path .lin\tmp, .lin\bin | Out-Null; $env:TMP = (Resolve-Path .lin\tmp).Path; $env:TEMP = $env:TMP; if (Test-Path .lin\bin\lin.exe.old) { Remove-Item .lin\bin\lin.exe.old -Force -ErrorAction SilentlyContinue }; if (Test-Path .lin\bin\lin.exe) { Move-Item .lin\bin\lin.exe .lin\bin\lin.exe.old -Force -ErrorAction SilentlyContinue }; & ".lin\bootstrap\{{bootstrap_ver}}\lin.exe" build compiler -o .lin/bin/lin.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
build: stage0
    mkdir -p .lin/tmp .lin/bin
    ./.lin/bootstrap/{{bootstrap_ver}}/lin build compiler -o .lin/bin/lin

# 运行测试（默认复用已构建的 .lin/bin/lin 并透传参数，如 `just test std`；改动 compiler 后执行 `just build test`）
[windows]
test *args="":
    if (-not (Test-Path .lin\bin\lin.exe)) { just build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }; New-Item -ItemType Directory -Force -Path .lin\tmp | Out-Null; $env:TMP = (Resolve-Path .lin\tmp).Path; $env:TEMP = $env:TMP; & .\.lin\bin\lin.exe test {{args}}; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
test *args="":
    [ -x ./.lin/bin/lin ] || just build
    ./.lin/bin/lin test {{args}}

# 运行基准测试（默认复用 .lin/bin/lin 并透传参数，如 `just bench compiler --format md`）
[windows]
bench *args="":
    if (-not (Test-Path .lin\bin\lin.exe)) { just build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }; New-Item -ItemType Directory -Force -Path .lin\tmp | Out-Null; $env:TMP = (Resolve-Path .lin\tmp).Path; $env:TEMP = $env:TMP; & .\.lin\bin\lin.exe bench {{args}}; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
bench *args="":
    [ -x ./.lin/bin/lin ] || just build
    ./.lin/bin/lin bench {{args}}

# 运行指定 .lin 文件或目录（若已存在 .lin/bin/lin 则直接复用；改动 compiler 后请先执行 just build）
[windows]
run target:
    if (-not (Test-Path .lin\bin\lin.exe)) { just build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }; New-Item -ItemType Directory -Force -Path .lin\tmp | Out-Null; $env:TMP = (Resolve-Path .lin\tmp).Path; $env:TEMP = $env:TMP; & .\.lin\bin\lin.exe run {{target}}; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
run target:
    [ -x ./.lin/bin/lin ] || just build
    ./.lin/bin/lin run {{target}}

# 格式化指定 .lin 文件（若已存在 .lin/bin/lin 则直接复用）
[windows]
fmt file:
    if (-not (Test-Path .lin\bin\lin.exe)) { just build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }; & .\.lin\bin\lin.exe fmt -w {{file}}; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
fmt file:
    [ -x ./.lin/bin/lin ] || just build
    ./.lin/bin/lin fmt -w {{file}}

# 生成官网与离线 API 文档（core + std -> site/docs/）
[windows]
docs:
    if (-not (Test-Path .lin\bin\lin.exe)) { just build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }; & .\.lin\bin\lin.exe doc core std --format html --home-url ../index.html -o site/docs; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

[unix]
docs:
    [ -x ./.lin/bin/lin ] || just build
    ./.lin/bin/lin doc core std --format html --home-url ../index.html -o site/docs

# 纯 Native 真自举不动点校验（零外部 gcc/linker）：stage1 == stage2 且通过 lin test
[windows]
bootstrap: build
    $ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force -Path .lin\tmp, .lin\bin | Out-Null; $env:TMP = (Resolve-Path .lin\tmp).Path; $env:TEMP = $env:TMP; & .\.lin\bin\lin.exe build compiler --no-cache -o .lin/bin/lin-native-stage1.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; & .\.lin\bin\lin-native-stage1.exe build compiler --no-cache -o .lin/bin/lin-native-stage2.exe; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; $sha = [System.Security.Cryptography.SHA256]::Create(); $h1 = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Resolve-Path .lin/bin/lin-native-stage1.exe).Path))).Replace('-', ''); $h2 = [System.BitConverter]::ToString($sha.ComputeHash([System.IO.File]::ReadAllBytes((Resolve-Path .lin/bin/lin-native-stage2.exe).Path))).Replace('-', ''); Write-Output "stage1 SHA256: $h1"; Write-Output "stage2 SHA256: $h2"; if ($h1.Length -ne 64 -or $h1 -ne $h2) { throw "native bootstrap fixed-point mismatch (stage1=$h1 != stage2=$h2)!" }; & .\.lin\bin\lin-native-stage2.exe test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; Write-Output 'Native bootstrap fixed-point OK (lin-native-stage1.exe == lin-native-stage2.exe)'

[unix]
bootstrap: build
    set -e; ./.lin/bin/lin build compiler --no-cache -o .lin/bin/lin-native-stage1; ./.lin/bin/lin-native-stage1 build compiler --no-cache -o .lin/bin/lin-native-stage2; if command -v sha256sum >/dev/null 2>&1; then h1=$(sha256sum .lin/bin/lin-native-stage1 | awk '{print $1}'); h2=$(sha256sum .lin/bin/lin-native-stage2 | awk '{print $1}'); else h1=$(shasum -a 256 .lin/bin/lin-native-stage1 | awk '{print $1}'); h2=$(shasum -a 256 .lin/bin/lin-native-stage2 | awk '{print $1}'); fi; echo "stage1 SHA256: $h1"; echo "stage2 SHA256: $h2"; if [ -z "$h1" ] || [ "$h1" != "$h2" ]; then echo "native bootstrap fixed-point mismatch (stage1=$h1 != stage2=$h2)!" >&2; exit 1; fi; ./.lin/bin/lin-native-stage2 test; echo 'Native bootstrap fixed-point OK (lin-native-stage1 == lin-native-stage2)'

# 兼容别名
bootstrap-native: bootstrap

# 将 editors/vscode 以软链/Junction 方式安装到本地 VS Code 扩展目录（可传自定义扩展目录）
[windows]
install-vscode ext_dir="": build
    $base = if ('{{ext_dir}}' -ne '') { '{{ext_dir}}' } else { Join-Path $env:USERPROFILE '.vscode\extensions' }; New-Item -ItemType Directory -Force -Path $base | Out-Null; $dst = Join-Path $base 'lin-lang'; if (Test-Path $dst) { cmd /c rmdir "$dst" 2>$null; if (Test-Path $dst) { Remove-Item -Recurse -Force $dst } }; $src = (Resolve-Path 'editors\vscode').Path; New-Item -ItemType Junction -Path $dst -Target $src | Out-Null; Write-Output "Installed Lin VS Code extension: $dst -> $src"

[unix]
install-vscode ext_dir="": build
    base="{{ext_dir}}"; [ -z "$base" ] && base="$HOME/.vscode/extensions"; mkdir -p "$base"; dst="$base/lin-lang"; rm -rf "$dst"; src="$(pwd)/editors/vscode"; ln -s "$src" "$dst"; echo "Installed Lin VS Code extension: $dst -> $src"

# 卸载本地 VS Code 扩展目录中的 lin-lang 链接
[windows]
uninstall-vscode ext_dir="":
    $base = if ('{{ext_dir}}' -ne '') { '{{ext_dir}}' } else { Join-Path $env:USERPROFILE '.vscode\extensions' }; $dst = Join-Path $base 'lin-lang'; if (Test-Path $dst) { cmd /c rmdir "$dst" 2>$null; if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }; Write-Output "Removed $dst" } else { Write-Output "Not installed: $dst" }

[unix]
uninstall-vscode ext_dir="":
    base="{{ext_dir}}"; [ -z "$base" ] && base="$HOME/.vscode/extensions"; dst="$base/lin-lang"; if [ -L "$dst" ] || [ -e "$dst" ]; then rm -rf "$dst"; echo "Removed $dst"; else echo "Not installed: $dst"; fi

# 将 editors/vscode 打包为可安装的 .vsix 扩展包（默认输出到 .lin/bin/）
[windows]
package-vscode version="" out_dir=".lin/bin":
    $ErrorActionPreference = 'Stop'; New-Item -ItemType Directory -Force -Path .lin\tmp, '{{out_dir}}' | Out-Null; $stage = Join-Path (Resolve-Path .lin\tmp).Path 'vsix_stage'; if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }; New-Item -ItemType Directory -Force -Path $stage | Out-Null; Copy-Item 'editors\vscode\*' $stage -Recurse -Force; Copy-Item 'LICENSE' (Join-Path $stage 'LICENSE') -Force; $verArg = '{{version}}'; $outAbs = (Resolve-Path '{{out_dir}}').Path; $pkgVer = node -e "const fs=require('fs'),p=require('path');const f=p.join(process.argv[1],'package.json');const d=JSON.parse(fs.readFileSync(f,'utf8'));const v=process.argv[2];if(v){const m=v.match(/^\d+\.\d+\.\d+/);if(m)d.version=m[0];fs.writeFileSync(f,JSON.stringify(d,null,2)+'\n');}console.log(v||d.version);" "$stage" "$verArg"; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; $outFile = Join-Path $outAbs ("lin-$pkgVer-vscode.vsix"); Push-Location $stage; try { npx --yes @vscode/vsce package --out $outFile; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } } finally { Pop-Location; Remove-Item -Recurse -Force $stage -ErrorAction SilentlyContinue }; Write-Output "Packaged VS Code extension: $outFile"

[unix]
package-vscode version="" out_dir=".lin/bin":
    set -e; mkdir -p .lin/tmp "{{out_dir}}"; stage="$(pwd)/.lin/tmp/vsix_stage"; rm -rf "$stage"; mkdir -p "$stage"; cp -r editors/vscode/. "$stage/"; cp LICENSE "$stage/LICENSE"; out_abs="$(cd "{{out_dir}}" && pwd)"; pkg_ver="$(node -e 'const fs=require("fs"),p=require("path");const f=p.join(process.argv[1],"package.json");const d=JSON.parse(fs.readFileSync(f,"utf8"));const v=process.argv[2];if(v){const m=v.match(/^[0-9]+\.[0-9]+\.[0-9]+/);if(m)d.version=m[0];fs.writeFileSync(f,JSON.stringify(d,null,2)+"\n");}console.log(v||d.version);' "$stage" "{{version}}")"; out_file="${out_abs}/lin-${pkg_ver}-vscode.vsix"; (cd "$stage" && npx --yes @vscode/vsce package --out "$out_file"); rm -rf "$stage"; echo "Packaged VS Code extension: $out_file"

# 将自举 Lin 编译器直接编译为无服务器浏览器 Playground 使用的 site/lin-compiler.wasm 与 site/vfs.json
[windows]
build-playground-wasm: build
    & .\.lin\bin\lin.exe build --target wasm32-freestanding compiler -o site/lin-compiler.wasm; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; node -e "const fs=require('fs');const paths=['runtime/types.lin','runtime/containers.lin','runtime/strings.lin','runtime/wasm/wasm_shim.lin','std/strings/strings.lin','std/json/json.lin','std/path/path.lin'];const vfs={};for(const p of paths){vfs[p]=fs.readFileSync(p,'utf8').replace(/\r/g,'');}fs.writeFileSync('site/vfs.json',JSON.stringify(vfs),'utf8');console.log('built site/vfs.json ('+paths.length+' files)');"

[unix]
build-playground-wasm: build
    ./.lin/bin/lin build --target wasm32-freestanding compiler -o site/lin-compiler.wasm
    node -e "const fs=require('fs');const paths=['runtime/types.lin','runtime/containers.lin','runtime/strings.lin','runtime/wasm/wasm_shim.lin','std/strings/strings.lin','std/json/json.lin','std/path/path.lin'];const vfs={};for(const p of paths){vfs[p]=fs.readFileSync(p,'utf8').replace(/\r/g,'');}fs.writeFileSync('site/vfs.json',JSON.stringify(vfs),'utf8');console.log('built site/vfs.json ('+paths.length+' files)');"

# 启动本地静态 HTTP 服务预览 site/（含 WASM Playground，默认 http://localhost:8080）
preview-site port="8080":
    node -e "const http=require('http'),fs=require('fs'),path=require('path');const root=path.resolve('site');const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png'};http.createServer((req,res)=>{const u=(req.url||'/').split('?')[0];const f=path.join(root,u==='/'?'index.html':u);if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);res.end('Not Found');return;}res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);}).listen({{port}},()=>console.log('Lin site preview: http://localhost:{{port}}'));"
