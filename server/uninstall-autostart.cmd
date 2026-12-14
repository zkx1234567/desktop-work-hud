@echo off
powershell.exe -NoProfile -Command "$s=New-Object -ComObject WScript.Shell;$p=Join-Path $s.SpecialFolders.Item('Startup') 'DeskHUD.lnk';if(Test-Path -LiteralPath $p){Remove-Item -LiteralPath $p}"
