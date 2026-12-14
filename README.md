# 桌面办公仪表盘 · Desktop Work HUD

**⬇ [下载本机服务 Download DesktopWorkHUD-Service.zip](https://github.com/zkx1234567/desktop-work-hud/releases/latest/download/DesktopWorkHUD-Service.zip)** — 解压后双击 `setup.cmd` / unzip and double-click `setup.cmd`

![Desktop Work HUD 功能预览](./docs/preview.gif)

[中文说明](#中文说明) | [English](#english)

---

<a id="中文说明"></a>
## 中文说明

### 这是什么

**桌面办公仪表盘** 是一款面向日常办公与开发场景的 **Wallpaper Engine 网页壁纸 + 本机零依赖采集服务**。它把一天中高频查看的信息安静地铺在桌面上，让你切回桌面一眼掌握全局，不再频繁在十几个窗口之间来回切换：

- **时钟与工作日进度**：时间、农历与二十四节气、上下班进度条、下班倒计时、午休提醒与本周进度
- **最近文档 · Office 可视化**：自动扫描最近打开的 Word / Excel / PowerPoint / PDF，生成纸页缩略预览（标题与正文摘要、表格前 10×6 格与数值折线、PPT 幻灯片提纲），点击即可用默认程序打开或定位文件
- **收件箱概览**：IMAP 只读预览未读数与最近 12 封邮件主题与摘要，绝不改动邮件已读状态
- **AI Agent 看板**：统一展示 **Claude Code / Codex / Antigravity (agy)** 近 72 小时会话，按项目归组，实时查看运行状态、任务清单进度、工具调用次数与最近动作
- **今日与明日日程**：聚合多路 ICS 订阅日历与本地日程，显示下一场会议倒计时
- **轻量待办清单**：直接读写本地 `todo.md`，壁纸内一键勾选，支持 `@日期` 与 `#标签`
- **系统状态、天气、最近文件与番茄钟**：CPU / 内存 / 磁盘 / 网速 / 电量、Open-Meteo 实时与 12 小时天气、最近下载与截图、内置专注番茄钟与办公小贴士

> 采集服务未连接时，壁纸显示**连接引导**（下载链接 + 教程）；在壁纸属性里打开「显示演示数据」可预览布局与配色。

---

### 界面预览

（演示数据）

| 深色 | 浅色 |
|---|---|
| ![Desktop Work HUD 深色](./docs/screenshots/hud-dark.png) | ![Desktop Work HUD 浅色](./docs/screenshots/hud-light.png) |

---

### 快速开始（推荐：一键安装）

1. 在 Wallpaper Engine 创意工坊订阅 **桌面办公仪表盘** 壁纸。没装本机服务时壁纸显示连接引导。
   - **获取下载链接**：在 Wallpaper Engine 里右键本壁纸 →「在创意工坊中打开」，简介第一行就是下载链接，选中复制即可（Wallpaper Engine 不允许壁纸自己写剪贴板，所以壁纸里的复制按钮可能无效）。也可以直接在浏览器输入 `github.com/zkx1234567/desktop-work-hud`，点本页顶部的下载链接。
2. 下载 **[DesktopWorkHUD-Service.zip](https://github.com/zkx1234567/desktop-work-hud/releases/latest/download/DesktopWorkHUD-Service.zip)**，解压后双击 `setup.cmd`：
   - 本机没有 Node.js 22.13+ 时，从 nodejs.org 官方下载便携版（约 30 MB，连不上时改用 npmmirror 镜像），校验 SHA256 后放到 `%LOCALAPPDATA%\DesktopWorkHUD\node`，不改 PATH
   - 服务装到 `%LOCALAPPDATA%\DesktopWorkHUD`，登录时隐藏自启；无需管理员权限，不改注册表
3. 自动打开设置页 `http://127.0.0.1:8996/setup`，按需填写天气城市、邮箱 IMAP 授权码、日历 ICS（随时可再打开修改）。壁纸 10 秒内切换为「实时同步」。

- **更新**：下载新版重新运行 `setup.cmd`，设置与待办保留
- **卸载**：运行 `%LOCALAPPDATA%\DesktopWorkHUD\uninstall.cmd`（可选保留设置）

### 从源码运行（开发者）

需要 Node.js 22.13+。运行 `server/start.cmd` 启动服务（`http://127.0.0.1:8996/` 可直接在浏览器预览界面，`node server/selftest.mjs` 自检各采集模块）；`node tools/build-we.mjs` 生成 WE 工程到 `we/`，`node tools/build-service.mjs` 打包安装包到 `dist/`。

---

### 配置 `server/config.local.json`

> 用一键安装的话，直接在设置页 `http://127.0.0.1:8996/setup` 填写即可，文件位于 `%LOCALAPPDATA%\DesktopWorkHUD\server\config.local.json`。下面是手动编辑的说明。

默认配置在 `server/config.json` 中（随仓库保存）。**请勿直接把隐私信息写进 `config.json`**，而是在 `server/` 目录下新建 `config.local.json`；启动时程序会将两份配置深度合并，`config.local.json` 优先覆盖，且已被 `.gitignore` 忽略。

完整示例：

```json
{
  "port": 8996,
  "watchDirs": [
    "C:\\Users\\你的用户名\\Desktop",
    "C:\\Users\\你的用户名\\Documents"
  ],
  "mail": {
    "type": "imap",
    "host": "imap.qq.com",
    "port": 993,
    "user": "yourname@qq.com",
    "pass": "这里填16位授权码而不是登录密码",
    "mailbox": "INBOX",
    "limit": 12
  },
  "calendar": [
    { "name": "工作日历", "ics": "https://example.com/calendar/your-secret.ics" }
  ],
  "weather": {
    "city": "上海",
    "lat": 31.2304,
    "lon": 121.4737
  }
}
```

#### 1. 邮箱 IMAP 与授权码说明

服务使用标准 IMAP over TLS（993 端口），**请务必填写邮箱的「授权码 / 应用专用密码」**，不要直接填账号登录密码：

| 邮箱服务商 | IMAP 服务器 (`host`) | 端口 (`port`) | 授权码 / 应用密码获取路径 |
|---|---|---|---|
| **QQ 邮箱** | `imap.qq.com` | `993` | 网页版 QQ 邮箱 → 设置 → 账号 → POP3/IMAP/SMTP 服务 → 开启 **IMAP/SMTP** → 按提示发短信生成 16 位授权码 |
| **163 / 126 邮箱** | `imap.163.com` / `imap.126.com` | `993` | 网页版设置 → POP3/SMTP/IMAP → 开启 **IMAP/SMTP 服务** → 新增授权密码并复制 |
| **Gmail** | `imap.gmail.com` | `993` | Google 账号安全设置中先开启**两步验证** → 搜索 **应用专用密码 (App Passwords)** → 生成 16 位密码（https://myaccount.google.com/apppasswords）；Gmail 的 IMAP 现已始终开启。国内网络需代理软件开启 TUN 模式，本服务不走系统代理 |
| **Outlook.com** | `outlook.office365.com` | `993` | 微软账户安全设置 → 开启双重验证 → 创建**应用密码**（注：部分个人版 Outlook 账户已要求 OAuth2，若基础认证被拒绝建议改用支持 IMAP 授权码的邮箱或本地转发） |

#### 2. 日历 ICS 订阅地址

在 `calendar` 数组中可添加任意数量的只读 `.ics` 链接：

- **飞书日历**：电脑端日历 → 左侧日历列表点击「…」→ 设置与共享 → 订阅日历 / 生成 ICS 链接
- **钉钉 / 企业微信**：日历设置 → 导出或订阅日历 → 复制 iCalendar (`.ics`) URL
- **Google Calendar**：网页端设置 → 选定日历 → 整合日历 → 复制「**iCal 格式的私密地址**」
- **Outlook 网页版**：设置 → 日历 → 共享日历 → 发布日历 → 复制 ICS 链接
- **Apple iCloud**：iCloud 日历 → 勾选「公开日历」后复制链接（把 `webcal://` 改成 `https://`）

如果不方便使用在线日历，也可以直接编辑 `server/data/agenda.json` 维护本地日程事件。

#### 3. 天气经纬度

天气数据来自开源免费的 **Open-Meteo**，**无需注册或申请 API Key**，只需填入城市名和经纬度即可：

- 北京：`lat: 39.9042, lon: 116.4074`
- 上海：`lat: 31.2304, lon: 121.4737`
- 深圳：`lat: 22.5431, lon: 114.0579`
- 杭州：`lat: 30.2741, lon: 120.1551`
- 成都：`lat: 30.5728, lon: 104.0668`

#### 4. 上下班时间与外观设置

**这些都不用写进 `config.local.json`**——点壁纸**左上角「⚙ 设置」**就能直接改，即时生效、自动保存：

- **布局**：拖动调整每个面板的大小、界面缩放、左侧给桌面图标留白、底部给任务栏留白、重置面板大小
- **外观**：主题（自动 / 浅色 / 深色）、语言、强调色、面板不透明度、背景压暗、毛玻璃开关
- **面板**：逐个显示或隐藏日程、待办、文档、Agent、邮件、天气、番茄钟、系统、下载
- **工作时间**：上下班、午休、工作日、番茄钟与休息时长、健康提醒
- **数据**：服务连接状态、打开本机服务设置页（邮箱 / 日历 / 天气）、演示数据开关

同样的选项在 Wallpaper Engine 右侧壁纸属性面板里也有（另有背景图、端口）；两边改同一项时，以最后在 Wallpaper Engine 里改的为准。

---

### 待办文件用法

待办内容保存在 `server/data/todo.md`，采用标准 Markdown 任务列表语法：

```markdown
# 今日待办

- [ ] 完成 Q4 季度汇报第 5 页数据核对 @2026-12-15 #汇报
- [ ] 跟进客户年框续约报价 @2026-12-14 #客户
- [x] 回复产品周报评审意见 #工作
- [ ] 预约年底体检 #个人
```

- `- [ ]` 表示未完成，`- [x]` 表示已完成；在壁纸上**直接点击勾选框**即可即时写回文件。
- `@YYYY-MM-DD` 自动识别为截止日期（过期会高亮提示）。
- `#标签` 自动提取为分类标签（每行识别第一个标签）。
- 点击待办卡片右上角的 **「编辑」** 按钮，会用系统记事本直接打开 `todo.md`。

---

### 隐私与安全说明

- **100% 本机运行**：所有文档解析、Agent 日志读取、系统监控均在你的电脑本地完成，**不向任何第三方服务器上传私人数据**（仅在你配置了天气或 ICS 链接时，向对应接口发起常规拉取请求）。
- **严格只读策略**：
  - 邮箱模块使用 IMAP `EXAMINE` 只读模式与 `BODY.PEEK`，**绝不会把未读邮件标为已读**，也不会删改任何邮件。
  - Office 文档采用共享只读方式解析，不占用或修改原文件；Agent 会话日志与 SQLite 数据库均以只读方式打开。
- **仅绑回环地址**：本机服务仅监听 `127.0.0.1`，局域网与外部设备无法访问。
- **零密码日志 & 零依赖**：服务端仅使用 Node.js 24 内置模块，无第三方 npm 依赖；任何日志与错误输出都不会打印密码或授权码。

---

### 常见问题

**Q：壁纸角落一直提示「采集服务未启动」，显示的都是演示数据？**  
A：确认已双击运行 `server/start.cmd` 且终端窗口未报错退出；如果修改过 `config.local.json` 的 `port`，请确保 Wallpaper Engine 壁纸属性里的端口与之保持一致。

**Q：运行 `start.cmd` 提示找不到 Node.js？**  
A：服务需要 **Node.js 24+**（用于内置 `node:sqlite` 等模块）。请前往 [nodejs.org](https://nodejs.org/) 安装 Node 24，安装后重新打开 `start.cmd` 即可。

**Q：端口 `8996` 被其他程序占用怎么办？**  
A：在 `server/config.local.json` 里设置 `"port": 8997`（或任意空闲端口），重启服务，并在 Wallpaper Engine 壁纸属性中同步修改服务端口。

**Q：部分 Office 文档卡片没有显示正文或表格预览？**  
A：目前完整解析新版 OOXML 格式（`.docx` / `.xlsx` / `.pptx`）与 PDF 页数；旧版二进制 `.doc` / `.xls` / `.ppt` 或加密受保护文档会安全回退为仅显示文件名、路径与基础信息，点击仍可正常打开。

**Q：配置邮箱后提示连接失败或认证失败？**  
A：请核对三点：① 邮箱网页端已手动开启 IMAP 服务；② `pass` 填的是**授权码 / 应用专用密码**而非登录密码；③ 端口为 `993` 且公司网络未拦截 993 端口。

**Q：日程时间差了 8 小时或重复会议没出现？**  
A：请确认订阅链接返回的是标准 `.ics` 内容，并检查系统时区设置。服务端支持常见 `Asia/Shanghai`、`UTC` 与 `DAILY/WEEKLY/MONTHLY` 重复规则。

---

### 致谢

本项目由 **Claude Code · Codex · Antigravity** 三方协作完成：

- **Codex**：Node 24 零依赖本机采集服务（`server/`）
- **Claude Code**：壁纸前端界面与 Wallpaper Engine 打包（`web/`、`we/`）
- **Antigravity**：双语文案、演示数据与项目文档（`copy/`）

---

<a id="english"></a>
## English

### What Is Desktop Work HUD

**Desktop Work HUD** is a calm, information-dense **Wallpaper Engine web wallpaper + zero-dependency local collector service** built for everyday office work and engineering workflows. Glance at your desktop to check everything that matters without juggling a dozen tabs:

- **Clock & Workday Progress**: Live clock, lunar calendar & 24 solar terms, workday progress bar, countdown to clock-out, lunch break indicator, and weekly progress.
- **Recent Docs & Office Previews**: Scans recent Word, Excel, PowerPoint, and PDF files and renders miniature paper cards—Word headings & excerpts, Excel 10×6 sheet previews with numeric sparklines, and PowerPoint slide outlines. Click any card to open or reveal in Explorer.
- **Read-Only Inbox**: Displays unread count and the latest 12 messages over IMAP (`EXAMINE` read-only mode—never alters unread flags).
- **AI Agent Board**: Tracks recent sessions (last 72 hours) across **Claude Code, Codex, and Antigravity (agy)** grouped by project, showing live status, plan checklists, tool calls, and last action.
- **Schedule**: Combines ICS calendar feeds and local `agenda.json` events for today and tomorrow with an up-next countdown.
- **Interactive To-Do**: Reads and toggles standard Markdown checkboxes in `server/data/todo.md`, supporting `@YYYY-MM-DD` due dates and `#tags`.
- **System, Weather, Recent Files & Focus Timer**: CPU, memory, disk, network speed, battery, Open-Meteo weather (12-hour forecast, no API key), recent downloads/screenshots, built-in Pomodoro timer, and desk tips.

> Until the local service is connected, the wallpaper shows a **setup guide** (download link + tutorial). Turn on "Show demo data" in properties to preview layouts and themes.

---

### Screenshots

(demo data)

| Dark | Light |
|---|---|
| ![Desktop Work HUD dark](./docs/screenshots/hud-dark.png) | ![Desktop Work HUD light](./docs/screenshots/hud-light.png) |

---

### Quick Start (one-click install)

1. Subscribe to **Desktop Work HUD** on the Wallpaper Engine Workshop. Until the local service is connected it shows a setup guide.
   - **Getting the link**: right-click the wallpaper in Wallpaper Engine → “Open in Workshop”; the first line of the description is the download link — select and copy it (Wallpaper Engine does not let wallpapers write to the clipboard, so the copy button inside the wallpaper may not work). Or type `github.com/zkx1234567/desktop-work-hud` into your browser and use the download link at the top.
2. Download **[DesktopWorkHUD-Service.zip](https://github.com/zkx1234567/desktop-work-hud/releases/latest/download/DesktopWorkHUD-Service.zip)**, unzip, and double-click `setup.cmd`:
   - If Node.js 22.13+ is missing, a portable build is downloaded from nodejs.org (npmmirror as fallback), SHA256-verified, and kept in `%LOCALAPPDATA%\DesktopWorkHUD\node` (PATH untouched)
   - The service installs into `%LOCALAPPDATA%\DesktopWorkHUD` and starts hidden at login — no admin rights, no registry changes
3. The settings page `http://127.0.0.1:8996/setup` opens: enter weather city, IMAP app password and ICS feeds as needed. The wallpaper switches to **Live** within 10 seconds.

- **Update**: run the new `setup.cmd`; settings and to-dos are kept
- **Uninstall**: run `%LOCALAPPDATA%\DesktopWorkHUD\uninstall.cmd`

### Run from source (developers)

Requires Node.js 22.13+. Run `server/start.cmd` (preview at `http://127.0.0.1:8996/`, self-test with `node server/selftest.mjs`); `node tools/build-we.mjs` builds the WE project into `we/`, `node tools/build-service.mjs` packages the installer into `dist/`.

---

### Configuring `server/config.local.json`

> With the one-click install, just use the settings page `http://127.0.0.1:8996/setup`; the file lives at `%LOCALAPPDATA%\DesktopWorkHUD\server\config.local.json`. Manual editing is described below.

Default settings live in `server/config.json`. Keep your personal credentials in a separate **`server/config.local.json`** file (deep-merged at startup and excluded via `.gitignore`):

```json
{
  "port": 8996,
  "watchDirs": [
    "C:\\Users\\YourName\\Desktop",
    "C:\\Users\\YourName\\Documents"
  ],
  "mail": {
    "type": "imap",
    "host": "imap.gmail.com",
    "port": 993,
    "user": "you@gmail.com",
    "pass": "16-char-app-password-here",
    "mailbox": "INBOX",
    "limit": 12
  },
  "calendar": [
    { "name": "Work", "ics": "https://example.com/calendar/private.ics" }
  ],
  "weather": {
    "city": "Shanghai",
    "lat": 31.2304,
    "lon": 121.4737
  }
}
```

#### 1. IMAP Mail & App Passwords

Use TLS port `993` and always provide an **App Password / Authorization Code** instead of your primary account password:

| Provider | IMAP Host | Port | How to Get an App Password |
|---|---|---|---|
| **QQ Mail** | `imap.qq.com` | `993` | Webmail Settings → Account → Enable **IMAP/SMTP** → generate a 16-char authorization code |
| **163 / 126 Mail** | `imap.163.com` / `imap.126.com` | `993` | Webmail Settings → POP3/SMTP/IMAP → Enable **IMAP/SMTP** → create an authorization password |
| **Gmail** | `imap.gmail.com` | `993` | Enable **2-Step Verification** in your Google Account → create an **App Password**(https://myaccount.google.com/apppasswords); IMAP is always on now. Behind a proxy, use TUN/system-wide mode — the service ignores system proxy settings |
| **Outlook.com** | `outlook.office365.com` | `993` | Microsoft Account Security → enable 2FA → generate an **App Password** *(Note: some personal Outlook accounts enforce OAuth2 and may reject basic IMAP auth)* |

#### 2. ICS Calendar Feeds

Add one or more read-only `.ics` subscription URLs under `calendar`:

- **Google Calendar**: Settings → select calendar → Integrate calendar → copy **Secret address in iCal format**
- **Outlook Web**: Settings → Calendar → Shared calendars → Publish a calendar → copy the ICS link
- **Feishu / DingTalk / WeCom**: Calendar Settings → Subscribe / Export → copy the `.ics` URL
- **Apple iCloud**: Enable Public Calendar and replace `webcal://` with `https://`

You can also add offline events directly in `server/data/agenda.json`.

#### 3. Weather Coordinates

Powered by **Open-Meteo** (free, no API key required). Just set your city label and coordinates—for example: Shanghai (`31.2304, 121.4737`), Beijing (`39.9042, 116.4074`), Tokyo (`35.6762, 139.6503`), London (`51.5072, -0.1276`), or San Francisco (`37.7749, -122.4194`).

#### 4. Work Hours & Visual Preferences

No JSON edits needed: click **⚙ Settings at the top left** of the wallpaper. Changes apply instantly and are saved:

- **Layout**: drag to resize every panel, UI scale, left margin for desktop icons, bottom margin for the taskbar, reset panel sizes
- **Look**: theme (Auto/Light/Dark), language, accent colour, panel opacity, background dim, frosted-glass blur
- **Panels**: show or hide calendar, to-dos, documents, agents, mail, weather, focus timer, system, downloads
- **Work hours**: start/end, lunch break, workdays, focus and break length, break reminders
- **Data**: service status, open the local service settings page (mail / calendar / weather), demo data

The same options are also in Wallpaper Engine's wallpaper properties (plus background image and port); if both change the same item, the latest change made in Wallpaper Engine wins.

---

### Using the To-Do File

Tasks live in `server/data/todo.md` as standard Markdown checklists:

```markdown
# Tasks

- [ ] Review Q4 slide deck numbers @2026-12-15 #report
- [ ] Confirm enterprise renewal quote @2026-12-14 #client
- [x] Reply to weekly product update #work
```

- Click any checkbox directly on the wallpaper to toggle `- [ ]` / `- [x]` in the file.
- Use `@YYYY-MM-DD` for due dates (overdue items are highlighted) and `#tag` for category badges.
- Click **Edit** on the Tasks card to open `todo.md` in Notepad.

---

### Privacy & Security

- **100% Local**: Document parsing, Agent session inspection, and system telemetry stay strictly on your machine—nothing is uploaded to any cloud server.
- **Strictly Read-Only**: Mail uses IMAP `EXAMINE` and `BODY.PEEK` so unread flags are never touched; Office files and Agent databases/logs are opened read-only.
- **Loopback Only**: The server binds strictly to `127.0.0.1` and is unreachable from other devices on your network.
- **Zero Dependencies & Safe Logging**: Built solely on Node.js 24 built-in modules. Passwords and auth codes are never written to logs.

---

### FAQ

**Why does the wallpaper show "Demo" or "Local service offline"?**  
Make sure `server/start.cmd` is running and that the port in `server/config.local.json` matches the port set in Wallpaper Engine's wallpaper properties (default `8996`).

**`start.cmd` says Node.js was not found?**  
Install **Node.js 24+** from [nodejs.org](https://nodejs.org/) (required for built-in `node:sqlite`), then relaunch `start.cmd`.

**Port `8996` is already in use?**  
Set `"port": 8997` (or another free port) in `server/config.local.json`, restart the server, and update the matching port in Wallpaper Engine properties.

**Why do some Office cards show metadata only without a preview?**  
Full content previews support modern OOXML formats (`.docx`, `.xlsx`, `.pptx`) and PDF page counts. Legacy binary `.doc/.xls/.ppt` or password-protected files gracefully fall back to file metadata while remaining clickable.

**IMAP authentication keeps failing?**  
Double-check that IMAP is enabled in your webmail settings, that `pass` contains an **App Password / Authorization Code** (not your login password), and that port `993` is not blocked by a corporate firewall.

---

### Credits

Built collaboratively by **Claude Code · Codex · Antigravity**:

- **Codex**: Zero-dependency Node 24 local collector service (`server/`)
- **Claude Code**: Wallpaper web frontend & Wallpaper Engine packaging (`web/`, `we/`)
- **Antigravity**: Bilingual copy, demo dataset, and documentation (`copy/`)
