# Wallpaper Engine 创意工坊发布文案

> 最终版简介正文见 [workshop-description.bbcode](workshop-description.bbcode)（已写进 WE 的 project.json），本文件为早期底稿。

---

## 标题 / Title

- **中文标题**：桌面办公仪表盘 — 办公桌面仪表盘（Office 预览 · AI Agent 看板 · 日程待办）
- **英文标题**：Desktop Work HUD — Office Productivity Dashboard (Office Previews · AI Agents · Schedule & Tasks)
- **双语合用标题（推荐）**：桌面办公仪表盘 · Office & AI Agent Desktop HUD

---

## 创意工坊简介（中文）

> 发布时这一段放在简介**第一行**，壁纸的引导卡会让用户来这里复制链接。

[b]⬇ 下载本机服务（显示你自己的数据必需）：[/b]
https://github.com/zkx1234567/desktop-work-hud/releases/latest/download/DesktopWorkHUD-Service.zip
选中上面的链接复制，粘贴到浏览器地址栏即可下载；解压后双击 setup.cmd。完整教程：https://github.com/zkx1234567/desktop-work-hud

桌面办公仪表盘 把桌面变成清爽的办公仪表盘，日常信息一屏掌控：

• 工时进度：时钟、农历节气、下班倒计时与午休提醒
• Office 预览：Word/Excel/PPT/PDF 纸页摘要，点击打开
• Agent 看板：追踪 Claude Code / Codex / agy 进度
• 邮件日程待办：IMAP 只读收件箱、ICS 日程、一键勾选待办
• 系统与专注：硬件网速、天气、最近截图与番茄钟

全本机只读、不上传数据，支持主题与多布局定制。

提示：需运行本机采集服务；未连接时壁纸显示连接引导和教程，可在属性里打开「显示演示数据」预览效果。

---

## Workshop Description (English)

[b]⬇ Download the local service (required to show your own data):[/b]
https://github.com/zkx1234567/desktop-work-hud/releases/latest/download/DesktopWorkHUD-Service.zip
Select and copy the link above, paste it into your browser to download, unzip, then double-click setup.cmd. Full guide: https://github.com/zkx1234567/desktop-work-hud

Turn your desktop into a calm, all-in-one productivity cockpit. Desktop Work HUD surfaces the tools and updates you check all day in clean translucent cards—no more alt-tabbing across a dozen windows:

• Workday Pulse: Live clock, lunar calendar & 24 solar terms, shift progress bar, lunch indicator, and clock-out countdown.
• Office Paper Previews: Miniature cards for recent Word, Excel, PowerPoint, and PDF files—complete with excerpts, 10×6 sheet grids, sparklines, and slide outlines. Click to open instantly.
• AI Agent Board: Track Claude Code, Codex, and Antigravity sessions grouped by project, with live status, plan checklists, and last tool calls.
• Inbox, Calendar & Tasks: Read-only IMAP inbox preview, ICS meeting countdowns, and interactive Markdown checklists you can tick off right on your wallpaper.
• System & Focus: CPU, RAM, disk, network, battery telemetry, Open-Meteo weather (no API key), recent downloads/screenshots, and a built-in Pomodoro timer.

Privacy-first by design: runs 100% locally on 127.0.0.1 with read-only access and zero cloud uploads. Customize themes, accent colors, layouts, work hours, and module visibility in Wallpaper Engine properties.

Note: Requires the local service for live data; until it is connected the wallpaper shows a setup guide. Turn on "Show demo data" in properties for a preview.

---

## 标签与分类建议 / Tags & Metadata

- **类型 / Type**：Web（网页）
- **分级 / Age Rating**：Everyone（全年龄）
- **分辨率 / Resolution**：Dynamic / Responsive（适配 1080p · 2K · 4K · 带鱼屏）
- **分类标签 / Genre Tags**：
  - `Technology`
  - `Minimalist`
  - `Customizable`
  - `Unspecified` / `Utility`
- **关键词 / Search Keywords**：
  - 中文：`办公`、`桌面仪表盘`、`HUD`、`时钟`、`待办`、`日程`、`天气`、`系统监控`、`番茄钟`、`Office`、`效率`、`AI Agent`
  - English: `Desktop Work HUD`, `Office`, `Productivity`, `Dashboard`, `HUD`, `Clock`, `Calendar`, `Todo`, `Weather`, `System Monitor`, `Pomodoro`, `Minimal`, `Developer`, `AI Agent`

---

## 显示你自己的数据 · Show your own data

壁纸未连接时会显示连接引导（含下载链接与教程按钮）。要显示你自己的 Office 文档、邮件、日历和 Agent 进度，需要装一个只在本机运行的小服务：

1. 下载 **DesktopWorkHUD-Service.zip**：https://github.com/zkx1234567/desktop-work-hud/releases/latest/download/DesktopWorkHUD-Service.zip （也可以直接从本页简介第一行复制；壁纸里的复制按钮会被 Wallpaper Engine 拦截），解压
2. 双击 `setup.cmd`：没有 Node.js 时会从 nodejs.org 官方下载便携版并校验 SHA256；装到 `%LOCALAPPDATA%\DesktopWorkHUD`，登录自动启动，无需管理员权限
3. 在自动打开的 `http://127.0.0.1:8996/setup` 里按需填写天气城市、邮箱 IMAP 授权码、日历 ICS

服务只监听 127.0.0.1，不上传任何数据；卸载运行 `%LOCALAPPDATA%\DesktopWorkHUD\uninstall.cmd`。

Until connected, the wallpaper shows a setup guide with download and tutorial buttons. To see your own documents, mail, calendar and agents, download **DesktopWorkHUD-Service.zip** from https://github.com/zkx1234567/desktop-work-hud/releases/latest/download/DesktopWorkHUD-Service.zip (or copy it from the first line of this description — Wallpaper Engine blocks clipboard access from inside wallpapers), unzip, double-click `setup.cmd`, then fill in the settings page that opens. Local-only (127.0.0.1), no admin rights, uninstall with `%LOCALAPPDATA%\DesktopWorkHUD\uninstall.cmd`.
