# 工位 DeskHUD 本机服务安装脚本
# 做的事：①找本机 Node.js（≥22.13），没有就从 nodejs.org 官方下载便携版并校验 SHA256；
# ②把采集服务复制到 %LOCALAPPDATA%\DeskHUD；③登录时隐藏启动；④立即启动并打开设置页。
# 不需要管理员权限，不改注册表，不装系统服务。卸载：运行安装目录里的 uninstall.cmd。
param([string]$InstallDir = $(if ($env:DESKHUD_HOME) { $env:DESKHUD_HOME } else { Join-Path $env:LOCALAPPDATA 'DeskHUD' }),
      [switch]$NoAutostart, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$ZH = (Get-UICulture).Name -like 'zh*'
function T($zh, $en) { if ($ZH) { $zh } else { $en } }
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
function Say($m, $c = 'Gray') { Write-Host $m -ForegroundColor $c }

$src = Join-Path $PSScriptRoot 'server'
if (-not (Test-Path (Join-Path $src 'server.mjs'))) { throw (T "找不到 server\server.mjs，请解压完整的安装包后再运行。" "server\server.mjs not found. Unzip the whole package first, then run setup again.") }
Say (T "`n== 工位 DeskHUD 本机服务安装 ==" "`n== DeskHUD local service setup ==") Cyan
Say (T "安装位置：$InstallDir" "Install folder: $InstallDir")
New-Item -ItemType Directory -Force $InstallDir | Out-Null
$serverDir = Join-Path $InstallDir 'server'

# ---------- 1. 停掉旧实例 ----------
$old = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*$serverDir\server.mjs*" }
foreach ($p in $old) { Say (T "停止旧的服务进程 $($p.ProcessId)" "Stopping old service process $($p.ProcessId)"); Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }

# ---------- 2. Node.js ----------
function Test-NodeOk($exe) {
  try { $v = (& $exe -v) 2>$null } catch { return $false }
  if ($v -notmatch '^v(\d+)\.(\d+)') { return $false }
  $ma = [int]$Matches[1]; $mi = [int]$Matches[2]
  return ($ma -ge 23) -or ($ma -eq 22 -and $mi -ge 13)
}
$node = $null
$local = Join-Path $InstallDir 'node\node.exe'
if ((Test-Path $local) -and (Test-NodeOk $local)) { $node = $local }
if (-not $node) {
  $cmd = Get-Command node.exe -ErrorAction SilentlyContinue
  if ($cmd -and (Test-NodeOk $cmd.Source)) { $node = $cmd.Source }
}
if ($node) { Say (T "使用已有 Node.js：$node ($(& $node -v))" "Using existing Node.js: $node ($(& $node -v))") Green }
else {
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  $mirrors = @('https://nodejs.org/dist/latest-v24.x/', 'https://registry.npmmirror.com/-/binary/node/latest-v24.x/')
  $sums = $null; $base = $null
  foreach ($m in $mirrors) {
    try { $sums = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 ($m + 'SHASUMS256.txt')).Content; $base = $m; break }
    catch { Say (T "  连接 $m 失败，换下一个源…" "  Could not reach $m, trying the next source…") DarkYellow }
  }
  if (-not $sums) { throw (T "无法下载 Node.js。请检查网络，或手动安装 Node.js 24 (https://nodejs.org) 后重新运行。" "Could not download Node.js. Check your connection, or install Node.js 24 from https://nodejs.org and run setup again.") }
  if ($sums -is [byte[]]) { $sums = [Text.Encoding]::ASCII.GetString($sums) }
  $line = ($sums -split "`n") | Where-Object { $_ -match "node-v[\d.]+-win-$arch\.zip\s*$" } | Select-Object -First 1
  if (-not $line) { throw (T "SHASUMS256.txt 中没有 win-$arch 版本" "No win-$arch build listed in SHASUMS256.txt") }
  $hash, $zipName = ($line.Trim() -split '\s+')
  $tmp = Join-Path $env:TEMP ("deskhud-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory $tmp | Out-Null
  try {
    $zip = Join-Path $tmp $zipName
    Say (T "下载 $zipName（约 30 MB）…" "Downloading $zipName (about 30 MB)…")
    $got = $false
    $ver = ($zipName -split '-')[1]   # 例如 v24.24.0；各源都按版本号目录下载，避免镜像的 latest 别名过期
    foreach ($m in @($base) + @($mirrors | Where-Object { $_ -ne $base })) {
      try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 600 (($m -replace 'latest-v24\.x/$', "$ver/") + $zipName) -OutFile $zip; $got = $true; break }
      catch { Say (T "  从 $m 下载失败，换下一个源…" "  Download from $m failed, trying the next source…") DarkYellow }
    }
    if (-not $got) { throw (T "Node.js 下载失败" "Node.js download failed") }
    $actual = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
    if ($actual -ne $hash.ToLower()) { throw (T "Node.js 安装包校验失败（SHA256 不匹配），已中止。" "Node.js package failed verification (SHA256 mismatch). Aborted.") }
    Say (T "SHA256 校验通过" "SHA256 verified") Green
    Expand-Archive $zip $tmp -Force
    $nodeDir = Join-Path $InstallDir 'node'
    if (Test-Path $nodeDir) { Remove-Item $nodeDir -Recurse -Force }
    Move-Item (Join-Path $tmp ($zipName -replace '\.zip$', '')) $nodeDir
  } finally { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
  $node = $local
  Say (T "Node.js 已放到 $nodeDir ($(& $node -v))" "Node.js installed to $nodeDir ($(& $node -v))") Green
}

# ---------- 3. 复制服务（保留已有设置与待办） ----------
New-Item -ItemType Directory -Force $serverDir | Out-Null
robocopy $src $serverDir /E /NFL /NDL /NJH /NJS /NP /XF config.local.json /XD data | Out-Null
if ($LASTEXITCODE -ge 8) { throw (T "复制服务文件失败 (robocopy $LASTEXITCODE)" "Copying service files failed (robocopy $LASTEXITCODE)") }
$global:LASTEXITCODE = 0
foreach ($f in 'uninstall.cmd', 'uninstall.ps1') { Copy-Item (Join-Path $PSScriptRoot $f) $InstallDir -Force }
$cfgLocal = Join-Path $serverDir 'config.local.json'
if (-not (Test-Path $cfgLocal)) { [IO.File]::WriteAllText($cfgLocal, '{}') }
Say (T "服务文件已复制" "Service files copied") Green

# ---------- 4. 启动器 + 登录自启 ----------
$vbs = Join-Path $InstallDir 'start-hidden.vbs'
$q = '""'
@(
  "' DeskHUD 隐藏启动（由 setup.ps1 生成）",
  'Set sh = CreateObject("WScript.Shell")',
  "sh.CurrentDirectory = `"$serverDir`"",
  "sh.Run `"$q$node$q $q$serverDir\server.mjs$q`", 0, False"
) | Set-Content -Path $vbs -Encoding Unicode
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'DeskHUD.lnk'
if ($NoAutostart) { if (Test-Path $lnk) { Remove-Item $lnk } }
else {
  $sh = New-Object -ComObject WScript.Shell
  $l = $sh.CreateShortcut($lnk)
  $l.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
  $l.Arguments = "`"$vbs`""
  $l.WorkingDirectory = $serverDir
  $l.Description = 'DeskHUD local data service'
  $l.Save()
  Say (T "已设置登录时自动启动（$lnk）" "Will start automatically at sign-in ($lnk)") Green
}

# ---------- 5. 启动并检查 ----------
$port = 8996
try { $port = (Get-Content (Join-Path $serverDir 'config.json') -Raw | ConvertFrom-Json).port } catch {}
Start-Process (Join-Path $env:SystemRoot 'System32\wscript.exe') -ArgumentList "`"$vbs`""
$ok = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 500
  try { if ((Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 "http://127.0.0.1:$port/api/snapshot").StatusCode -eq 200) { $ok = $true; break } } catch {}
}
if (-not $ok) { throw (T "服务没有在端口 $port 上启动。可能端口被占用；可在 $serverDir\config.json 改 port，并在壁纸设置里改成同一端口。" "The service did not start on port $port. The port may be in use: change port in $serverDir\config.json and set the same port in the wallpaper properties.") }
Say (T "`n服务已运行：http://127.0.0.1:$port" "`nService running: http://127.0.0.1:$port") Green
Say (T "壁纸会在几秒内自动连接，显示你的数据。" "The wallpaper will connect automatically within a few seconds.")
Say (T "下一步：在打开的设置页里填写天气城市、邮箱和日历（都可以跳过）。" "Next: fill in weather city, mail and calendar on the settings page that opens (all optional).")
if (-not $NoBrowser) { Start-Process "http://127.0.0.1:$port/setup" }
