# 桌面办公仪表盘 卸载：停止服务、移除登录自启、删除安装目录（可选择保留设置与待办）
param([switch]$KeepSettings, [switch]$Yes)
$ErrorActionPreference = 'Stop'
$ZH = (Get-UICulture).Name -like 'zh*'
function T($zh, $en) { if ($ZH) { $zh } else { $en } }
$dir = $PSScriptRoot
$serverDir = Join-Path $dir 'server'
if (-not (Test-Path (Join-Path $serverDir 'server.mjs'))) { throw (T "这里不像 Desktop Work HUD 安装目录：$dir" "This does not look like a Desktop Work HUD install folder: $dir") }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*$serverDir\server.mjs*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'DesktopWorkHUD.lnk'
if (Test-Path $lnk) { Remove-Item $lnk -Force }
$oldLnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'DeskHUD.lnk'   # 改名前的旧快捷方式，指向本目录时一并移除
if ((Test-Path $oldLnk) -and ((New-Object -ComObject WScript.Shell).CreateShortcut($oldLnk).Arguments -like "*$dir\*")) { Remove-Item $oldLnk -Force }
Write-Host (T "已停止服务并移除登录自启。" "Service stopped and removed from startup.") -ForegroundColor Green
if (-not $Yes -and -not $KeepSettings) {
  $a = Read-Host (T "是否保留你的设置（邮箱/日历/天气）和待办，方便以后重装？[Y/n]" "Keep your settings (mail/calendar/weather) and to-dos for a later reinstall? [Y/n]")
  $KeepSettings = $a -notmatch '^[nN]'
}
Start-Sleep -Milliseconds 500
$keep = @()
if ($KeepSettings) { $keep = @('config.local.json', 'data') }
Get-ChildItem $serverDir -Force | Where-Object { $keep -notcontains $_.Name } | Remove-Item -Recurse -Force
foreach ($n in 'node', 'start-hidden.vbs', 'uninstall.cmd') { $p = Join-Path $dir $n; if (Test-Path $p) { Remove-Item $p -Recurse -Force } }
if (-not $KeepSettings) {
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host (T "已全部删除：$dir" "Removed everything: $dir") -ForegroundColor Green
} else {
  Remove-Item (Join-Path $dir 'uninstall.ps1') -Force -ErrorAction SilentlyContinue
  Write-Host (T "已卸载，设置和待办保留在 $serverDir（重新运行安装包即可恢复）" "Uninstalled. Settings and to-dos kept in $serverDir (run setup again to restore).") -ForegroundColor Green
}
