# 工位 DeskHUD — 办公桌面壁纸 · 规格书

一张 Wallpaper Engine 网页壁纸 + 一个本机采集服务。壁纸只负责显示；所有读文件/读邮件/读 Agent 会话的事都由
本机服务 `server/` 完成，壁纸通过 `http://127.0.0.1:8996/api/*` 拿 JSON。服务没开时壁纸自动用演示数据。

## 分工

| 目录 | 负责 | 内容 |
|---|---|---|
| `server/` | **Codex** | Node 24 零依赖采集服务（只用内置模块，含 `node:sqlite`、`zlib`、`tls`） |
| `web/` | **Claude** | 壁纸前端（HTML/CSS/JS，无构建） |
| `copy/` | **agy** | 界面文案、演示数据、README、创意工坊简介 |
| `we/` | Claude | 打包出的 WE 工程（web/ 拷贝 + project.json） |

各方只改自己的目录。

## 功能模块

1. **时钟与工作日进度**：时间、日期、农历/节气（前端算）、上班进度条（上下班时间可配）、下班倒计时、周进度、午休提示。
2. **最近文档 · Office 可视化**：Word / Excel / PowerPoint / PDF 最近文件，渲染成“缩略纸页”：
   Word 显示标题、各级标题、正文前几行、字数页数；Excel 显示首表前 10×6 格的小表格 + 数值列迷你折线；
   PPT 显示内嵌缩略图（docProps/thumbnail.jpeg）或首页标题 + 页数 + 每页标题列表。点击卡片 → 用默认程序打开。
3. **邮件框**：未读数、最近 12 封（发件人、主题、时间、摘要、未读/星标）。IMAP 只读（EXAMINE），用户自己在
   `config.local.json` 填授权码；未配置时显示配置提示。
4. **Agent 看板**：Claude Code / Codex / Antigravity(agy) 三家的近期会话，按项目归组：项目名、哪个 Agent、状态
   （工作中/空闲/等待/出错）、计划清单进度（update_plan / TodoWrite）、最后一个动作、工具调用数、耗时。
   进程是否在运行。
5. **日程**：读 ICS 订阅地址（config 可配，可多个）+ 本地 `data/agenda.json`；显示今天和明天，下一个会议倒计时。
6. **待办**：`data/todo.md`（`- [ ]`/`- [x]` 行）。壁纸里点勾选框可切换；“编辑”按钮用记事本打开文件。
7. **系统状态**：CPU、内存、各磁盘剩余、网速上下行、开机时长、电池（若有）。
8. **天气**（可选）：Open-Meteo（无需 key），config 填经纬度。
9. **最近下载 / 截图**：Downloads 与 Pictures\Screenshots 最近 6 个文件，截图给缩略图。
10. **专注番茄钟**：前端本地计时，点击开始/暂停；完成次数存 localStorage。

## 服务端约定（Codex）

- 监听 `127.0.0.1:8996`（config 可改），**只绑回环地址**。
- 所有响应带 `Access-Control-Allow-Origin: *`；`OPTIONS` 预检还要回
  `Access-Control-Allow-Private-Network: true`、`Access-Control-Allow-Methods: GET,POST,OPTIONS`、
  `Access-Control-Allow-Headers: Content-Type`。（WE 从 file:// 页面请求 localhost。）
- `GET /` 及静态文件：伺服 `../web/` 目录（浏览器预览用）。
- 配置：`server/config.json`（默认，入库）被 `server/config.local.json`（用户私密，gitignore）深合并覆盖。
- 数据目录：`server/data/`（todo.md、agenda.json、缓存）。首次启动不存在就用示例内容创建。
- 任何时候不在日志里打印密码/授权码。
- 每个采集器独立出错不影响其他：出错时该块返回 `{ "ok": false, "error": "简短原因" }`。
- 刷新周期（可配）：system 3 s，agents 5 s，office 30 s，mail 120 s，calendar 300 s，weather 1800 s，files 30 s。
  缓存结果，接口直接返回缓存。

### 接口

所有时间都是 ISO 8601 字符串（带时区），大小是字节数。

`GET /api/snapshot` → 汇总所有块：
```json
{ "ok": true, "ts": "...", "version": 1,
  "office": {...}, "mail": {...}, "agents": {...}, "calendar": {...},
  "todo": {...}, "system": {...}, "weather": {...}, "files": {...} }
```

`GET /api/stream` → SSE。任何块更新时发 `event: <块名>`，`data: <该块 JSON>`；连接时先发一次 `event: snapshot`。
每 20 s 发 `: ping` 注释保活。

各块结构：

```jsonc
// office
{ "ok": true, "updated": "...",
  "recent": [
    { "id": "a1b2c3d4",              // 路径的 sha1 前 8 位，作为打开/缩略图的句柄
      "name": "季度汇报.pptx",
      "dir": "E:\\工作\\汇报",       // 所在目录（完整）
      "ext": "pptx",
      "kind": "word|excel|ppt|pdf|other",
      "modified": "...", "accessed": "...", "size": 123456,
      "exists": true,
      "preview": {                    // 没法解析时为 null
        // word:
        "title": "...", "headings": [{"level":1,"text":"..."}], "paragraphs": ["前 6 段正文，每段截 160 字"],
        "words": 3210, "pages": 7, "author": "...", "lastModifiedBy": "...",
        // excel:
        "sheets": ["Sheet1","数据"], "activeSheet": "Sheet1",
        "grid": [["A1","B1",...], ...],   // 首表前 10 行 × 6 列，显示值（共享字符串已解析，数字保留原样字符串）
        "series": {"name":"列标题","values":[1,2,3]},   // 首个以数字为主的列，最多 40 个值；没有则 null
        "rows": 120, "cols": 8,
        // ppt:
        "slides": [{"title":"...","bullets":["...", "..."]}],  // 最多 12 页，每页最多 4 条
        "slideCount": 18, "thumb": "/api/office/thumb/a1b2c3d4",  // 有内嵌缩略图才给
        // pdf:
        "pages": 12
      } } ] }
```
来源：`%APPDATA%\Microsoft\Windows\Recent\*.lnk`（解析目标路径）、Office MRU 注册表
`HKCU\Software\Microsoft\Office\16.0\{Word,Excel,PowerPoint}\User MRU\*\File MRU`、以及 config.watchDirs
（默认 桌面、文档，深度 2，近 14 天修改）。去重、按最近访问/修改排序，最多 16 条。只收 docx/doc/xlsx/xls/csv/pptx/ppt/pdf/md/txt。
解析 OOXML 要自己写最小 zip 读取器（中央目录 + inflateRaw）。文件被占用时用共享读打开，失败就 preview=null。
解析结果按 (路径, mtime, size) 缓存。

`GET /api/office/thumb/:id` → image/jpeg（pptx/docx/xlsx 的 docProps/thumbnail.*）。
`POST /api/open/:id` → 用默认程序打开该文件（`explorer.exe` 或 `cmd /c start "" "<path>"`，注意转义），只允许当前
列表里的 id，也接受 `files` 块里的 id。`POST /api/reveal/:id` → 在资源管理器中选中它。

```jsonc
// mail
{ "ok": true, "configured": true, "account": "me@example.com", "updated": "...",
  "unread": 5, "total": 1203,
  "messages": [ { "id": "uid", "from": "张三", "fromAddr": "z@x.com", "subject": "...",
                  "date": "...", "snippet": "正文前 120 字（纯文本，已解码）", "unread": true, "flagged": false,
                  "hasAttachment": false } ] }
// 未配置：{ "ok": true, "configured": false }
```
config.mail: `{ "type": "imap", "host": "imap.qq.com", "port": 993, "user": "...", "pass": "...", "mailbox": "INBOX", "limit": 12 }`。
实现：node:tls 手写最小 IMAP（LOGIN、EXAMINE、UID SEARCH、UID FETCH (FLAGS INTERNALDATE ENVELOPE BODY.PEEK[TEXT]<0.2048>) 等），
解码 RFC2047 主题、quoted-printable/base64 正文、GBK/GB18030（TextDecoder 支持）。只读，绝不改标记。

```jsonc
// agents
{ "ok": true, "updated": "...",
  "running": { "claude": true, "codex": false, "agy": true },   // 进程检测（tasklist），每 10 s
  "sessions": [
    { "agent": "claude|codex|agy", "id": "...",
      "project": "office-desk",         // cwd 的最后一段；没有 cwd 就用标题
      "cwd": "E:\\Claude\\office-desk",
      "title": "第一条用户消息的前 60 字",
      "lastUser": "最后一条用户消息前 80 字",
      "lastText": "最后一条助手文字前 140 字",
      "lastTool": "Bash: npm test",     // 最后一次工具调用（名字 + 简短参数）
      "toolCalls": 42, "turns": 7,
      "model": "claude-opus-5-5",
      "startedAt": "...", "updatedAt": "...",
      "state": "working|idle|waiting|error",
      "plan": [ { "content": "...", "status": "pending|in_progress|completed" } ],   // 最后一次计划；无则 []
      "tokens": 123456                  // 能拿到就给，否则 null
    } ] }
```
来源：
- Claude Code：`~/.claude/projects/*/*.jsonl`（每行一个事件；assistant 消息里 `tool_use` 块；计划来自 `mcp__ccd_turn__update_plan` 或 `TodoWrite` 的 input，update_plan 可能是增量 advance，要按顺序重放）。
- Codex：`~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`（session_meta 里有 cwd；`update_plan` 函数调用带 plan）。
- agy：`~/.gemini/antigravity-cli/conversations/*.db`（SQLite，`node:sqlite` 只读打开；`steps` 表的 blob 是 protobuf，
  可以用最小 protobuf 解码或抽取可读 UTF-8 字符串，拿到首条用户提示、最后文字、步数、工作目录）。
  `brain/<id>/` 可能有计划类 markdown（task.md 等），有就读出清单。
只取近 72 h 修改过的会话，按 updatedAt 降序最多 18 条。只读尾部（大文件从末尾读 512 KB + 开头读 64 KB）。
state：文件 90 s 内有写入且对应进程在跑 → working；最后一条是助手在问用户/等待权限 → waiting；最后是错误 → error；否则 idle。

```jsonc
// calendar
{ "ok": true, "updated": "...",
  "events": [ { "title": "...", "start": "...", "end": "...", "allDay": false, "location": "...", "source": "工作日历" } ] }
// 今天 0 点到后天 0 点。ICS 处理 RRULE 的 DAILY/WEEKLY（BYDAY）/MONTHLY 基本形式、EXDATE、TZID（至少 Asia/Shanghai 与 UTC）。
```
config.calendar: `[{ "name": "工作日历", "ics": "https://..." }]`；外加 `data/agenda.json`（同结构的 events 数组）。

```jsonc
// todo
{ "ok": true, "file": "...\\todo.md", "items": [ { "line": 3, "text": "...", "done": false, "due": "2026-12-15", "tag": "工作" } ] }
// 文本里的 `@2026-12-15` → due，`#标签` → tag（第一个）。
```
`POST /api/todo/toggle` body `{ "line": 3 }` → 切换该行勾选并返回新的 todo 块。`POST /api/todo/edit` → 记事本打开 todo.md。

```jsonc
// system
{ "ok": true, "cpu": 23.5, "cpuName": "...", "cores": 16,
  "mem": { "used": 0, "total": 0 },
  "disks": [ { "name": "C:", "free": 0, "total": 0 } ],
  "net": { "up": 1234, "down": 56789 },     // 字节/秒
  "uptime": 12345, "battery": { "percent": 80, "charging": true } | null,
  "host": "电脑名" }
```

```jsonc
// weather
{ "ok": true, "configured": true, "city": "北京", "temp": -2.5, "code": 3, "wind": 12, "humidity": 40,
  "high": 3, "low": -6, "hourly": [ { "t": "...", "temp": -1, "code": 2, "pop": 10 } ] }  // 未来 12 h
```

```jsonc
// files
{ "ok": true, "downloads": [ { "id": "...", "name": "...", "size": 0, "modified": "...", "kind": "..." } ],
  "screenshots": [ { "id": "...", "name": "...", "modified": "...", "thumb": "/api/files/thumb/<id>" } ] }
```
`GET /api/files/thumb/:id` → 原图（png/jpg），仅限 screenshots 列表里的。

### 启动与自启

- `server/start.cmd`：找 node（PATH 里没有时用 `C:\Users\<用户>\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe`，用 `%USERPROFILE%` 拼），前台运行。
- `server/start-hidden.vbs`：无窗口启动。
- `server/install-autostart.cmd` / `uninstall-autostart.cmd`：在 shell:startup 放/删快捷方式指向 vbs。
- `server/selftest.mjs`：逐个跑采集器一次，打印每块的 ok/条数/耗时，不打印内容细节。

## 前端约定（Claude）

- 先 `GET /api/snapshot`，再连 `/api/stream`；失败每 10 s 重试，期间显示演示数据并在角落提示“采集服务未启动”。
- 文案和演示数据来自 `web/strings.js`、`web/demo-data.js`（由 `copy/*.json` 生成）。
- WE 属性（project.json）：主题（自动/浅/深）、强调色、背景图、面板透明度、缩放、布局（右侧/双侧/底部）、
  各模块开关、上下班时间、午休时间、演示模式、服务端口。

## 文案约定（agy）

- `copy/strings.json`：所有界面文案，`{ "zh": {...}, "en": {...} }`，键名由 Claude 给出。
- `copy/demo-data.json`：与 `/api/snapshot` 同结构的演示数据，内容像一位真实上班族的一天（虚构人名、虚构公司）。
- `copy/README.md`：中英双语使用说明（安装服务、配置邮箱授权码、ICS、天气、自启、隐私说明：全部本机、只读）。
- `copy/workshop.md`：创意工坊标题 + 中英简介 + 标签建议。
