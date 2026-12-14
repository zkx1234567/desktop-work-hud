桌面办公仪表盘 · 本机数据服务 / Local data service
==================================================

壁纸本身只负责显示。Office 最近文档、Agent 进度、邮件、日历、系统状态这些真实数据，
由这个只在本机运行的小服务读取（只监听 127.0.0.1，不对外开放，不上传任何数据）。
没装服务时，壁纸显示演示数据。

安装 Install
  1. 解压整个文件夹（不要在压缩包里直接运行）
  2. 双击 setup.cmd
     - 本机没有 Node.js 22.13+ 时，会从 nodejs.org 官方下载便携版（约 30 MB），
       校验 SHA256 后放到 %LOCALAPPDATA%\DesktopWorkHUD\node，不改系统 PATH，不需要管理员权限
     - 服务装到 %LOCALAPPDATA%\DesktopWorkHUD，并设为登录时自动启动（隐藏运行）
  3. 自动打开 http://127.0.0.1:8996/setup ，按需填写天气城市、邮箱（IMAP 授权码）、日历 ICS
     以后也可以随时在浏览器里打开这个地址修改

  Double-click setup.cmd. It installs into %LOCALAPPDATA%\DesktopWorkHUD (no admin rights),
  downloads portable Node.js from nodejs.org if needed (SHA256-verified),
  starts the service at login, then opens the settings page.

更新 Update   重新运行新版 setup.cmd，设置和待办会保留。
卸载 Uninstall 运行 %LOCALAPPDATA%\DesktopWorkHUD\uninstall.cmd。

读取的内容 What it reads (all local, read-only except your todo file)
  - Windows "最近使用" 列表、Office 最近文件记录、你指定的文档目录（生成缩略预览）
  - Claude Code / Codex / Antigravity 的本机会话记录（只读，用于显示进度）
  - CPU / 内存 / 磁盘 / 电量；下载和截图文件夹
  - 你在设置页填写的邮箱（IMAP 只读最近邮件标题）、日历订阅、天气（Open-Meteo）
  - 待办保存在 %LOCALAPPDATA%\DesktopWorkHUD\server\data\todo.md

端口 Port   默认 8996。被占用时改 server\config.json 的 port，并在壁纸设置里改成同一端口。
