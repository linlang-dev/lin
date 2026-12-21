# Lin programming language installer for Windows (x86_64 & ARM64)
# Usage: irm https://linlang-dev.github.io/lin/install.ps1 | iex
# Optional env vars:
#   $env:LIN_VERSION      Install a specific release tag (default: latest)
#   $env:LIN_INSTALL_DIR  Target directory (default: $HOME\.lin)
#   $env:LIN_REPO         Override GitHub repository (default: linlang-dev/lin)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
} catch {}

$Repo = if ($env:LIN_REPO) { $env:LIN_REPO } else { 'linlang-dev/lin' }
$InstallDir = if ($env:LIN_INSTALL_DIR) { $env:LIN_INSTALL_DIR } else { Join-Path $HOME '.lin' }

$ArchRaw = $null
try {
  $osArch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture
  if ($osArch) { $ArchRaw = $osArch.ToString().ToLower() }
} catch {}
if (-not $ArchRaw) {
  $procArch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
  $ArchRaw = if ($procArch) { $procArch.ToLower() } else { '' }
}
switch ($ArchRaw) {
  'x64'   { $Arch = 'x86_64' }
  'amd64' { $Arch = 'x86_64' }
  'arm64' { $Arch = 'aarch64' }
  default { throw "Unsupported Windows architecture: $ArchRaw" }
}

$Version = $env:LIN_VERSION
if (-not $Version) {
  Write-Host 'Resolving latest Lin release...'
  try {
    $req = [System.Net.HttpWebRequest]::Create("https://github.com/$Repo/releases/latest")
    $req.UserAgent = 'lin-installer'
    $req.AllowAutoRedirect = $false
    $resp = $req.GetResponse()
    $loc = $resp.Headers['Location']
    $resp.Close()
    if ($loc -and $loc -match '/tag/([^/?#]+)$') {
      $Version = $Matches[1]
    }
  } catch {
    $Version = ''
  }
  if (-not $Version) {
    $rel = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers @{ 'User-Agent' = 'lin-installer' }
    $Version = $rel.tag_name
  }
  if (-not $Version) { throw 'Failed to resolve latest release version; set $env:LIN_VERSION explicitly.' }
}

$Pkg = "lin-$Version-windows-$Arch"
$Archive = "$Pkg.zip"
$BaseUrl = "https://github.com/$Repo/releases/download/$Version"

$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("lin-install-" + [System.Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

try {
  $ZipPath = Join-Path $TmpDir $Archive
  Write-Host "Downloading $Archive ($Version)..."
  Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/$Archive" -OutFile $ZipPath

  try {
    $SumsPath = Join-Path $TmpDir 'SHA256SUMS.txt'
    Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/SHA256SUMS.txt" -OutFile $SumsPath
    $match = Select-String -Path $SumsPath -Pattern ([regex]::Escape($Archive) + '$') | Select-Object -First 1
    if ($match) {
      $Expected = ($match.Line.Trim() -split '\s+')[0].ToLower()
      $Actual = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLower()
      if ($Actual -ne $Expected) {
        throw "SHA-256 mismatch for $Archive (expected $Expected, got $Actual)"
      }
      Write-Host "Verified SHA-256: $Actual"
    }
  } catch {
    if ($_.Exception.Message -like 'SHA-256 mismatch*') { throw }
  }

  $ExtractDir = Join-Path $TmpDir 'extract'
  Expand-Archive -Path $ZipPath -DestinationPath $ExtractDir -Force
  $StageSrc = Join-Path $ExtractDir $Pkg

  $UseUnified = $false
  try {
    $vParts = ($Version -replace '-.*$', '').Split('.')
    if ($vParts.Length -ge 2) {
      $vMaj = [int]$vParts[0]
      $vMin = [int]$vParts[1]
      if ($vMaj -gt 0 -or $vMin -ge 18) { $UseUnified = $true }
    }
  } catch {
    $UseUnified = $false
  }

  $BinDir = Join-Path $InstallDir 'bin'
  New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
  if ($UseUnified) {
    $TcDir = Join-Path (Join-Path $InstallDir 'toolchains') $Version
    Get-ChildItem -Path $ToolchainsDir -Filter "$Version.old.*" -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path $TcDir) {
      Remove-Item -Recurse -Force $TcDir -ErrorAction SilentlyContinue
      if (Test-Path $TcDir) {
        $MovedTc = "$TcDir.old." + [System.Guid]::NewGuid().ToString('N').Substring(0, 8)
        Move-Item -Path $TcDir -Destination $MovedTc -Force
        Remove-Item -Recurse -Force $MovedTc -ErrorAction SilentlyContinue
      }
    }
    New-Item -ItemType Directory -Force -Path $TcDir | Out-Null
    foreach ($sub in @('bin', 'core', 'std', 'runtime', 'docs', 'editors')) {
      $srcSub = Join-Path $StageSrc $sub
      if (Test-Path $srcSub) {
        Copy-Item -Path $srcSub -Destination (Join-Path $TcDir $sub) -Recurse -Force
      }
    }
    foreach ($f in @('README.md', 'LICENSE')) {
      $srcF = Join-Path $StageSrc $f
      if (Test-Path $srcF) { Copy-Item -Path $srcF -Destination (Join-Path $TcDir $f) -Force }
    }
    $DstBin = Join-Path $BinDir 'lin.exe'
    $SrcBin = Join-Path (Join-Path $TcDir 'bin') 'lin.exe'
    Get-ChildItem -Path $BinDir -Filter 'lin.exe.old*' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    if (Test-Path $DstBin) {
      $OldBin = "$DstBin.old"
      if (Test-Path $OldBin) { $OldBin = "$DstBin.old." + [System.Guid]::NewGuid().ToString('N').Substring(0, 8) }
      Move-Item -Path $DstBin -Destination $OldBin -Force
      Copy-Item -Path $SrcBin -Destination $DstBin -Force
      Remove-Item -Path $OldBin -Force -ErrorAction SilentlyContinue
    } else {
      Copy-Item -Path $SrcBin -Destination $DstBin -Force
    }
    [System.IO.File]::WriteAllText((Join-Path $InstallDir 'default_toolchain'), "$Version`n", (New-Object System.Text.UTF8Encoding($false)))
    foreach ($legacy in @('core', 'std', 'runtime', 'docs', 'editors')) {
      $legacyDir = Join-Path $InstallDir $legacy
      if (Test-Path $legacyDir) { Remove-Item -Recurse -Force $legacyDir }
    }
  } else {
    foreach ($sub in @('bin', 'core', 'std', 'runtime', 'docs', 'editors')) {
      $srcSub = Join-Path $StageSrc $sub
      if (Test-Path $srcSub) {
        $dstSub = Join-Path $InstallDir $sub
        if (Test-Path $dstSub) { Remove-Item -Recurse -Force $dstSub }
        Copy-Item -Path $srcSub -Destination $dstSub -Recurse -Force
      }
    }
    foreach ($f in @('README.md', 'LICENSE')) {
      $srcF = Join-Path $StageSrc $f
      if (Test-Path $srcF) { Copy-Item -Path $srcF -Destination (Join-Path $InstallDir $f) -Force }
    }
  }
  if ($env:LIN_NO_MODIFY_PATH -ne '1') {
    [Environment]::SetEnvironmentVariable('LIN_HOME', $InstallDir, 'User')
    $env:LIN_HOME = $InstallDir
    $UserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    if (-not $UserPath) { $UserPath = '' }
    $pathEntries = $UserPath -split ';' | Where-Object { $_ -ne '' }
    if ($pathEntries -notcontains $BinDir) {
      $newPath = if ($UserPath) { "$BinDir;$UserPath" } else { $BinDir }
      [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
      $env:Path = "$BinDir;$env:Path"
      Write-Host "Added $BinDir to User PATH."
    }
  }

  Write-Host ""
  Write-Host "Installed Lin $Version to $InstallDir"
  & (Join-Path $BinDir 'lin.exe') version
} finally {
  Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
}
