@echo off
setlocal
set "DESK_VBS=%~dp0start-hidden.vbs"
powershell.exe -NoProfile -Command "$s=New-Object -ComObject WScript.Shell;$l=$s.CreateShortcut((Join-Path $s.SpecialFolders.Item('Startup') 'DesktopWorkHUD.lnk'));$l.TargetPath=$env:DESK_VBS;$l.Save()"
