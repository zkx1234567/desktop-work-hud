Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
cmd = fs.BuildPath(fs.GetParentFolderName(WScript.ScriptFullName), "start.cmd")
sh.Run Chr(34) & cmd & Chr(34), 0, False
