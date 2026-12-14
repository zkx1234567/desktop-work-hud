// web/ → we/（WE 网页壁纸工程）。只写本地 we/，不碰 WE 安装目录。
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const src = path.join(root, 'web'), dst = path.join(root, 'we');
fs.mkdirSync(dst, { recursive: true });
for (const f of fs.readdirSync(src)) fs.copyFileSync(path.join(src, f), path.join(dst, f));
let o = 0;
const P = (text, type, value, extra = {}) => Object.assign({ order: o++, text, type, value }, extra);
const combo = (text, value, opts) => P(text, 'combo', value, { options: opts.map(([label, v]) => ({ label, value: v })) });
const props = {
  schemecolor: P('ui_browse_properties_scheme_color', 'color', '0.478 0.635 1'),
  lang: combo('语言 Language', 'auto', [['跟随系统 Auto', 'auto'], ['中文', 'zh'], ['English', 'en']]),
  theme: combo('主题 Theme', 'auto', [['自动（白天浅色）Auto', 'auto'], ['深色 Dark', 'dark'], ['浅色 Light', 'light']]),
  accent: P('强调色 Accent', 'color', '0.478 0.635 1'),
  bgimage: P('背景图 Background image', 'file', '', { fileType: 'image' }),
  bgdim: P('背景压暗 Background dim', 'slider', 0.45, { min: 0, max: 0.9, step: 0.05, precision: 2 }),
  panelopacity: P('面板不透明度 Panel opacity', 'slider', 0.62, { min: 0.2, max: 1, step: 0.02, precision: 2 }),
  glass: P('毛玻璃 Frosted glass', 'bool', true),
  flute: P('竖条玻璃宽度 Flute width', 'slider', 66, { min: 30, max: 140, step: 2 }),
  bgfps: P('背景帧率 Background FPS', 'slider', 30, { min: 10, max: 60, step: 5 }),
  uiscale: P('界面缩放 UI scale', 'slider', 1, { min: 0.7, max: 1.3, step: 0.05, precision: 2 }),
  reserve: P('左侧留给桌面图标 (px) Left space for icons', 'slider', 150, { min: 28, max: 600, step: 2 }),
  bottom: P('底部留给任务栏 (px) Bottom space for taskbar', 'slider', 48, { min: 0, max: 200, step: 2 }),
  editlayout: P('布局编辑模式（拖动调整每个框）Edit layout', 'bool', false),
  workstart: P('上班时间 Work start (HH:MM)', 'textinput', '09:00'),
  workend: P('下班时间 Work end', 'textinput', '18:00'),
  lunchstart: P('午休开始 Lunch start', 'textinput', '12:00'),
  lunchend: P('午休结束 Lunch end', 'textinput', '13:30'),
  workdays: combo('工作日 Workdays', 5, [['周一至周五 Mon–Fri', 5], ['周一至周六 Mon–Sat', 6]]),
  focusmin: P('番茄钟分钟 Focus minutes', 'slider', 25, { min: 10, max: 60, step: 5 }),
  breakmin: P('休息分钟 Break minutes', 'slider', 5, { min: 3, max: 20, step: 1 }),
  reminders: P('喝水/起身/护眼提醒 Reminders', 'bool', true),
  show_office: P('显示：最近文档 Docs', 'bool', true),
  show_agents: P('显示：Agent 看板 Agents', 'bool', true),
  show_mail: P('显示：邮件 Mail', 'bool', true),
  show_calendar: P('显示：日程 Calendar', 'bool', true),
  show_todo: P('显示：待办 To-do', 'bool', true),
  show_weather: P('显示：天气 Weather', 'bool', true),
  show_focus: P('显示：番茄钟 Focus', 'bool', true),
  show_system: P('显示：系统 System', 'bool', true),
  show_files: P('显示：下载/截图 Files', 'bool', true),
  demo: P('显示演示数据（仅预览效果）Show demo data', 'bool', false),
  port: P('本机服务端口 Service port', 'textinput', '8996'),
};
// 工坊文案：标题/标签在这里，简介正文在 copy/workshop-description.bbcode；预览 GIF 由 tools/make_gif.py 生成到 we/preview.gif
// 注意：装进 WE 后 project.json 归用户（他会在编辑器里改文案），以后同步只合并缺失的 properties，不要覆盖这几项
const pj = { file: 'index.html', type: 'web', title: '桌面办公仪表盘 Desktop Work HUD — 文档预览 · 邮件 · AI Agent 进度 · 日程与系统状态',
  preview: fs.existsSync(path.join(dst, 'preview.gif')) ? 'preview.gif' : 'preview.jpg',
  description: fs.readFileSync(path.join(root, 'copy', 'workshop-description.bbcode'), 'utf8').trim(),
  tags: ['Technology'], general: { supportsaudioprocessing: false, properties: props } };
fs.writeFileSync(path.join(dst, 'project.json'), JSON.stringify(pj, null, 2));
console.log('we/ built:', fs.readdirSync(dst).join(', '));
