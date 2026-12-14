# Desktop Work HUD 本机服务

使用 Node 24 内置模块，无需 npm 安装。前台运行 start.cmd，后台运行 start-hidden.vbs。默认仅监听 127.0.0.1:8996。首次采集完成前各块返回正在采集，完成后通过 SSE 发布。按规格允许任意来源跨域访问，服务运行时网页能够读取快照和触发本机操作，请只在可信浏览环境中使用。

## 文件清单

- server.mjs 管理 HTTP、静态预览、SSE、定时调度和当前文件句柄。只接收当前缓存的八位 ID。打开和定位通过独立参数调用 explorer.exe。
- lib/common.mjs 提供配置、路径、系统命令和待办安全检查。lib/collect.mjs 负责采集器注册、工作线程和错误隔离。
- config.json 保存默认配置。config.local.example.json 可复制为 config.local.json，对象递归覆盖，数组整体替换。intervals 单位为秒。邮件、订阅、天气默认关闭。.gitignore 排除本地配置和 data/。
- start.cmd、start-hidden.vbs、install-autostart.cmd、uninstall-autostart.cmd 分别用于前台启动、隐藏启动、安装和移除当前用户启动快捷方式。
- selftest.mjs 单次采集。verify.mjs 验证解析样例并临时启动真实服务，通过 fetch 验证接口，最后停止子进程。测试前需确保配置端口空闲。
- agenda.example.json 为本地日程样例。运行时遵循唯一可写文件限制，仅初始化 data/todo.md。data/agenda.json 缺失按空数组读取，需使用时可自行复制样例。
- 各采集器及辅助模块如下。

## 采集器与限制

- lib/office.mjs、lib/lnk.mjs 解析 Recent 的 LinkInfo、相对路径和 Office 16 File MRU，合并默认桌面、文档两层内近 14 天修改的文件。按时间去重排序取 16 条。仅接受盘符路径，特殊 Shell 目标、网络共享、重定向目录和部分注册表编码可能漏收。可在 watchDirs 指定实际目录。
- lib/zip.mjs、lib/ooxml.mjs 通过共享只读文件描述符读取中央目录和所需条目，支持存储与 Deflate，单条目上限 32 MiB。按路径、修改时间和大小缓存。Word 提取常见样式和属性，Excel 读取共享字符串和公式缓存值，PPT 按关系排序取前 12 页，页首文字作为标题，仅提取 JPEG 缩略图。无 Office 自动化，旧格式、加密、ZIP64、复杂 XML 或独占锁可能无预览。PDF 仅扫描前 16 MiB，页数可能缺失或不准。
- lib/mail-imap.mjs 使用 TLS、LOGIN、EXAMINE、UID SEARCH 和 BODY.PEEK，未发送改标记命令。支持 RFC2047、QP、Base64、GB 系编码和基本 multipart。仅取正文前 2048 字节，附件判断和摘要可能不完整。未实现 OAuth、STARTTLS 和非 ASCII 邮箱目录的 modified UTF-7 转换。
- lib/agents.mjs 每 10 秒调用 tasklist，失败时使用 PowerShell 的 .NET 进程列表。取 72 小时内最近 18 条。JSONL 读取前 64 KiB 和末 512 KiB，重放 Claude 计划及 Codex update_plan。中段事件、超长行会遗漏，计数和计划可能不全。首条提示缺失时尝试 Codex 会话索引，再回退到项目名。状态由时间、进程、末次问句和错误推断。
- agy 使用 node:sqlite 只读与 query_only，超时为零。无 WAL 时以 immutable 读取主库，避免新建辅助文件。有回滚日志、WAL 缺少共享内存文件或读取报错时跳过。immutable 不参与 SQLite 锁协调，正在变化的数据库可能显示旧快照。按首尾预算提取 steps 的 protobuf 字段，另读 brain 下 task.md。字段变化或超大单步可能导致信息缺失。
- lib/calendar-ics.mjs 合并本地数组和 ICS，按系统本地今天至后天零点筛选。支持 UTC、上海和本地时间、基本日周月重复、BYDAY 周规则、COUNT、INTERVAL、UNTIL 和 EXDATE。不实现任意时区夏令时、复杂月规则和例外实例重写。
- lib/todo.mjs 使用从 1 起算的物理行号，解析首个日期和标签，保留换行符。同步切换勾选，轮询外部编辑。避免同时在记事本和壁纸修改同一行。
- lib/system.mjs 使用 CPU 时间差、statfs 和 Windows 网络计数器、电源状态。首轮网速为零，虚拟网卡可能造成重复统计。系统接口不可用时网速为零、电池为空。
- lib/weather.mjs 使用 Open-Meteo 当前、每日和未来 12 小时预测，时间按 Unix 秒转 ISO。需要经纬度及网络。
- lib/files.mjs 分别取默认下载目录和截图目录最近 6 项，截图只提供当前列表内 PNG/JPEG 原图。未自动查找重定向目录。

## 验证范围

未配置真实邮箱、远程 ICS 或天气，未进行外部账户联调。未执行自启安装、实际打开用户文档或更改已有待办。解析测试采用合成数据。

## 自测结果

| 块 | ok | 条数 | 耗时 |
|---|---|---:|---:|
| office | true | 2 | 64 ms |
| mail | true | 0 | 0 ms |
| agents | true | 18 | 578 ms |
| calendar | true | 0 | 0 ms |
| todo | true | 1 | 1 ms |
| system | true | 4 | 628 ms |
| weather | true | 0 | 0 ms |
| files | true | 12 | 15 ms |

- snapshot ok 861 ms
- SSE snapshot / update ok
- OPTIONS ok
- routes ok
- stop ok

## 2026-12-14 第二轮会话采集

- agents.mjs 按路径缓存 JSONL 解析状态和字节偏移。首次按 1 MiB 分块完整扫描，超过 50 MiB 也保留全量计划历史。半行等换行后再解析，文件缩小或替换时重读。首次扫描耗时随文件总量增加。
- Claude 过滤工具结果、元消息和注入内容，保留粘贴正文，用最后的 cwd 取项目名。重放 mcp__ccd_turn__update_plan 的 items、advance、done/start 和 TodoWrite。
- Codex 使用首条有效用户消息首句作标题，保留 update_plan。exec 优先显示命令，无显式命令时显示脚本摘要，最多 80 字。
- 在项目根目录运行 node server/selftest.mjs 和 node server/agents-check.mjs。后者按制表符输出 agent、state、project、标题前 20 字、计划条数、工具调用数、用户轮次。已验证跨 UTF-8 半行追加、重复读取、截短、替换和计划状态变更。
