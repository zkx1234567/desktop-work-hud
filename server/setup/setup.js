'use strict';
const $ = id => document.getElementById(id);
const PRESETS = [['Gmail','Gmail','imap.gmail.com'],['Outlook / 365','Outlook / 365','outlook.office365.com'],['iCloud','iCloud','imap.mail.me.com'],['Yahoo','Yahoo','imap.mail.yahoo.com'],
  ['QQ 邮箱','QQ Mail','imap.qq.com'],['企业微信邮箱','Tencent Exmail','imap.exmail.qq.com'],['163','163','imap.163.com'],['126','126','imap.126.com'],['阿里企业邮','Alibaba Mail','imap.qiye.aliyun.com']];
let hasPass = false;
const I18N = {
  zh: { sub: '本机服务设置', lead1: '这里的设置只保存在你自己的电脑上', lead2: '，不会上传到任何地方。邮箱密码只发给你填写的邮件服务器。',
    status: '运行状态', weather: '天气', search: '搜索', city: '城市', lat: '纬度', lon: '经度', cityq: '输入城市名搜索，例如 上海',
    weatherHint: '天气来自 Open-Meteo，免费、无需账号。清空纬度经度即关闭。', mail: '邮箱（IMAP）', host: '服务器', port: '端口', user: '账号', mailbox: '文件夹',
    pass: '授权码 / 应用专用密码', mailHint: 'QQ、163、Gmail、Outlook 等都要先在邮箱网页版的设置里开启 IMAP，并生成"授权码 / 应用专用密码"，不要填登录密码。Desktop Work HUD 只读取最近邮件的标题，不会改动或发送邮件。',
    clearPass: '删除已保存的密码', cal: '日历（ICS）', addcal: '＋ 添加日历', calHint: '在 Outlook / Google / 飞书 / 钉钉 / 企业微信日历里找"订阅链接"或"ICS 地址"，以 https:// 或 webcal:// 开头。',
    dirs: '文档目录', dirsHint: '除了 Office 最近使用记录外，额外扫描这些目录里的 Word / Excel / PPT / PDF（每行一个，只看两层）。', save: '保存并应用',
    foot: '卸载：运行安装目录里的 uninstall.cmd。Agent 进度、Office 最近文档、系统状态无需设置，自动读取。',
    passSaved: '已保存（留空则不变）', calName: '名称', del: '删除', searching: '搜索中…', notFound: '没有找到，换个写法试试', searchFail: '搜索失败（需要联网），也可以直接填纬度经度',
    saving: '保存中…', saved: '已保存，正在重新采集，状态稍后刷新 ✓', saveFail: '保存失败：', checkInput: '请检查填写内容', readFail: '读取设置失败',
    unset: '未设置', ok: '正常', err: '出错', noResp: '服务没有响应',
    n: { agents: 'Agent 进度', office: 'Office 文档', mail: '邮箱', calendar: '日历', weather: '天气', system: '系统状态', todo: '待办', files: '下载与截图' } },
  en: { sub: 'Local service settings', lead1: 'These settings stay on this computer', lead2: ' and are never uploaded. Your mail password is sent only to the mail server you enter.',
    status: 'Status', weather: 'Weather', search: 'Search', city: 'City', lat: 'Latitude', lon: 'Longitude', cityq: 'Search a city, e.g. London',
    weatherHint: 'Weather comes from Open-Meteo — free, no account. Clear latitude/longitude to turn it off.', mail: 'Mail (IMAP)', host: 'Server', port: 'Port', user: 'Account', mailbox: 'Folder',
    pass: 'App password', mailHint: 'Gmail, Outlook, iCloud, QQ etc. require IMAP to be enabled and an app password to be generated in the web mail settings — do not use your login password. Desktop Work HUD only reads recent subject lines; it never changes or sends mail.',
    clearPass: 'Remove saved password', cal: 'Calendar (ICS)', addcal: '+ Add calendar', calHint: 'In Outlook / Google / iCloud calendar settings, look for the "secret address in iCal format" or "subscribe" link — it starts with https:// or webcal://.',
    dirs: 'Document folders', dirsHint: 'Besides Office’s recent-files list, also scan these folders for Word / Excel / PowerPoint / PDF (one per line, two levels deep).', save: 'Save & apply',
    foot: 'To uninstall, run uninstall.cmd in the install folder. Agent progress, recent Office documents and system stats need no setup.',
    passSaved: 'Saved — leave empty to keep', calName: 'Name', del: 'Remove', searching: 'Searching…', notFound: 'Nothing found — try another spelling', searchFail: 'Search failed (needs internet). You can also type latitude and longitude.',
    saving: 'Saving…', saved: 'Saved. Collecting again — status refreshes shortly ✓', saveFail: 'Save failed: ', checkInput: 'please check your input', readFail: 'Could not load settings',
    unset: 'not set', ok: 'OK', err: 'error', noResp: 'Service not responding',
    n: { agents: 'Agent progress', office: 'Office documents', mail: 'Mail', calendar: 'Calendar', weather: 'Weather', system: 'System', todo: 'To-dos', files: 'Downloads & screenshots' } },
};
let LANG = localStorage.getItem('deskhud.setup.lang') || (/^zh/i.test(navigator.language) ? 'zh' : 'en');
const t = k => I18N[LANG][k] ?? I18N.zh[k];
function applyLang() {
  document.documentElement.lang = LANG === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll('[data-i]').forEach(el => { el.textContent = t(el.dataset.i); });
  document.querySelectorAll('[data-ph]').forEach(el => { el.placeholder = t(el.dataset.ph); });
  document.querySelectorAll('#langsw button').forEach(b => b.classList.toggle('on', b.dataset.l === LANG));
  document.querySelectorAll('.cal').forEach(d => { d.querySelector('input').placeholder = t('calName'); d.querySelector('button').title = t('del'); });
  if (hasPass) $('pass').placeholder = t('passSaved');
  PRESETS.forEach(([zh, en], i) => { const b = $('presets').children[i]; if (b) b.textContent = LANG === 'en' ? en : zh; });
  showGuide();
  status();
}
document.querySelectorAll('#langsw button').forEach(b => b.onclick = () => { LANG = b.dataset.l; localStorage.setItem('deskhud.setup.lang', LANG); applyLang(); });


/* 各邮箱获取"应用专用密码 / 授权码"的步骤（界面以各家网页为准） */
const GUIDES = {
  'imap.gmail.com': {
    zh: { t: 'Gmail 设置步骤', s: [
      '打开 Google 账号的「两步验证」并开启：https://myaccount.google.com/signinoptions/twosv',
      '打开「应用专用密码」页面：https://myaccount.google.com/apppasswords ，名称随便填（如 Desktop Work HUD），点「创建」',
      '复制弹出的 16 位密码（形如 abcd efgh ijkl mnop，带不带空格都行），粘贴到下面的「授权码 / 应用专用密码」',
      '账号填完整 Gmail 地址，服务器 imap.gmail.com，端口 993，点「保存并应用」，上方状态里「邮箱 — 正常」即成功'],
      n: ['Gmail 的 IMAP 现在始终开启，不用另外打开。', '看不到「应用专用密码」：通常是两步验证还没开；公司/学校的 Google Workspace 账号可能被管理员禁用。',
          '在国内使用：本服务直接连接 imap.gmail.com:993，不走系统代理。代理软件需开启 TUN / 虚拟网卡（全局透明）模式，否则会显示采集失败。'] },
    en: { t: 'Gmail setup', s: [
      'Turn on 2-Step Verification for your Google Account: https://myaccount.google.com/signinoptions/twosv',
      'Open App passwords: https://myaccount.google.com/apppasswords — name it anything (e.g. Desktop Work HUD) and click Create',
      'Copy the 16-character password (like abcd efgh ijkl mnop — spaces optional) into “App password” below',
      'Account = your full Gmail address, server imap.gmail.com, port 993, then Save & apply. “Mail — OK” in Status means it worked'],
      n: ['IMAP is always on in Gmail now — nothing else to enable.', 'No “App passwords” page? 2-Step Verification is probably off, or your Workspace admin has disabled app passwords.',
          'Behind a proxy: the service connects to imap.gmail.com:993 directly and ignores system proxy settings — use your proxy’s TUN / system-wide mode.'] } },
  'imap.qq.com': {
    zh: { t: 'QQ 邮箱设置步骤', s: ['网页版 QQ 邮箱 → 设置 → 账号与安全（旧版在「账户」页）', '开启「IMAP/SMTP 服务」，按提示用手机验证后生成授权码', '把授权码填到下面，账号填完整 QQ 邮箱地址，服务器 imap.qq.com，端口 993'], n: [] },
    en: { t: 'QQ Mail setup', s: ['Web QQ Mail → Settings → Account & Security', 'Enable the IMAP/SMTP service and generate an authorization code (SMS verification)', 'Paste the code below; account = full QQ address, server imap.qq.com, port 993'], n: [] } },
  'imap.exmail.qq.com': {
    zh: { t: '企业微信邮箱设置步骤', s: ['网页版企业邮箱 → 设置 → 收发信设置，开启 IMAP/SMTP 服务', '若开启了「安全登录」，在「客户端专用密码」里生成密码填到下面；否则填登录密码', '服务器 imap.exmail.qq.com，端口 993'], n: [] },
    en: { t: 'Tencent Exmail setup', s: ['Web Exmail → Settings → enable IMAP/SMTP', 'If secure login is on, generate a client-specific password and paste it below', 'Server imap.exmail.qq.com, port 993'], n: [] } },
  'imap.163.com': {
    zh: { t: '163 邮箱设置步骤', s: ['网页版 163 邮箱 → 设置 → POP3/SMTP/IMAP', '开启「IMAP/SMTP 服务」，按提示获取授权码', '把授权码填到下面，服务器 imap.163.com，端口 993'], n: [] },
    en: { t: '163 Mail setup', s: ['Web 163 Mail → Settings → POP3/SMTP/IMAP', 'Enable IMAP/SMTP and get an authorization code', 'Paste it below; server imap.163.com, port 993'], n: [] } },
  'imap.126.com': {
    zh: { t: '126 邮箱设置步骤', s: ['网页版 126 邮箱 → 设置 → POP3/SMTP/IMAP', '开启「IMAP/SMTP 服务」，按提示获取授权码', '把授权码填到下面，服务器 imap.126.com，端口 993'], n: [] },
    en: { t: '126 Mail setup', s: ['Web 126 Mail → Settings → POP3/SMTP/IMAP', 'Enable IMAP/SMTP and get an authorization code', 'Paste it below; server imap.126.com, port 993'], n: [] } },
  'imap.mail.me.com': {
    zh: { t: 'iCloud 邮件设置步骤', s: ['打开 https://account.apple.com → 登录与安全 → App 专用密码，生成一个', '账号填完整的 @icloud.com 地址，密码填刚生成的 App 专用密码', '服务器 imap.mail.me.com，端口 993'], n: [] },
    en: { t: 'iCloud Mail setup', s: ['Go to https://account.apple.com → Sign-In and Security → App-Specific Passwords and generate one', 'Account = your full @icloud.com address, password = the app-specific password', 'Server imap.mail.me.com, port 993'], n: [] } },
  'imap.mail.yahoo.com': {
    zh: { t: 'Yahoo 邮箱设置步骤', s: ['Yahoo 账户 → 账户安全 → 生成应用密码', '把应用密码填到下面，服务器 imap.mail.yahoo.com，端口 993'], n: [] },
    en: { t: 'Yahoo Mail setup', s: ['Yahoo Account → Account security → Generate app password', 'Paste it below; server imap.mail.yahoo.com, port 993'], n: [] } },
  'imap.qiye.aliyun.com': {
    zh: { t: '阿里企业邮箱设置步骤', s: ['网页版 → 设置 → 客户端设置，开启 IMAP', '若开启了二次验证，生成「三方客户端安全密码」填到下面', '服务器 imap.qiye.aliyun.com，端口 993'], n: [] },
    en: { t: 'Alibaba Mail setup', s: ['Web mail → Settings → Client settings → enable IMAP', 'If 2-step verification is on, generate a third-party client password', 'Server imap.qiye.aliyun.com, port 993'], n: [] } },
  'outlook.office365.com': {
    zh: { t: 'Outlook / Microsoft 365 说明', s: ['微软已停止 Outlook.com / Hotmail 个人账号用密码登录 IMAP（只允许 OAuth 授权），Desktop Work HUD 暂时无法连接这类账号', '公司的 Microsoft 365 账号也通常禁用了密码登录 IMAP，需要管理员单独开启'], n: [] },
    en: { t: 'Outlook / Microsoft 365', s: ['Microsoft no longer allows password sign-in to IMAP for Outlook.com / Hotmail personal accounts (OAuth only), so Desktop Work HUD cannot connect to them yet', 'Work Microsoft 365 accounts usually have password IMAP disabled too; your admin would have to allow it'], n: [] } },
};
function linkify(el, text) {
  text.split(/(https:\/\/[^\s，,）)]+)/).forEach((part, i) => {
    if (i % 2) { const a = document.createElement('a'); a.href = part; a.target = '_blank'; a.rel = 'noopener'; a.textContent = part; el.appendChild(a); }
    else el.appendChild(document.createTextNode(part));
  });
}
function showGuide() {
  const box = $('guide'), g = GUIDES[$('host').value.trim().toLowerCase()];
  box.textContent = ''; box.hidden = !g; if (!g) return;
  const c = g[LANG] || g.zh, h = document.createElement('b'); h.textContent = c.t; box.appendChild(h);
  const ol = document.createElement('ol'); c.s.forEach(x => { const li = document.createElement('li'); linkify(li, x); ol.appendChild(li); }); box.appendChild(ol);
  c.n.forEach(x => { const p = document.createElement('p'); linkify(p, x); box.appendChild(p); });
}
function calRow(c = {}) {
  const d = document.createElement('div'); d.className = 'cal';
  d.innerHTML = '<input><input placeholder="https://… .ics"><button type="button">✕</button>';
  const [n, u] = d.querySelectorAll('input'); n.value = c.name || ''; u.value = c.ics || '';
  d.querySelector('button').onclick = () => d.remove();
  n.placeholder = t('calName'); d.querySelector('button').title = t('del');
  $('cals').appendChild(d);
}
function fill(c) {
  $('dir').textContent = String(c.dir).replace(/[\\/]+$/, '');
  const w = c.weather || {};
  $('city').value = w.city || ''; $('lat').value = w.latitude ?? ''; $('lon').value = w.longitude ?? '';
  const m = c.mail || {};
  $('host').value = m.host || ''; $('port').value = m.port || 993; $('user').value = m.user || ''; $('mailbox').value = m.mailbox || 'INBOX';
  hasPass = m.hasPass; $('pass').value = ''; $('clearPass').checked = false;
  $('pass').placeholder = hasPass ? t('passSaved') : '';
  $('clearPass').parentElement.style.display = hasPass ? '' : 'none';
  $('cals').textContent = ''; (c.calendar || []).forEach(calRow);
  $('dirs').value = (c.watchDirs || []).join('\n');
  showGuide();
}
PRESETS.forEach(([zh, en, h]) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = LANG === 'en' ? en : zh;
  b.onclick = () => { $('host').value = h; $('port').value = 993; showGuide(); };
  $('presets').appendChild(b);
});
$('addcal').onclick = () => calRow();

async function searchCity() {
  const q = $('cityq').value.trim(); if (!q) return;
  const ul = $('cities'); ul.textContent = t('searching');
  try {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=' + LANG + '&name=' + encodeURIComponent(q));
    const j = await r.json(); ul.textContent = '';
    (j.results || []).forEach(x => {
      const li = document.createElement('li');
      li.textContent = [x.name, x.admin1, x.country].filter(Boolean).join(' · ') + `  (${x.latitude.toFixed(2)}, ${x.longitude.toFixed(2)})`;
      li.onclick = () => { $('city').value = x.name; $('lat').value = x.latitude; $('lon').value = x.longitude; ul.textContent = ''; };
      ul.appendChild(li);
    });
    if (!ul.children.length) ul.textContent = t('notFound');
  } catch { ul.textContent = t('searchFail'); }
}
$('citygo').onclick = searchCity;
$('cityq').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); searchCity(); } };

$('f').onsubmit = async e => {
  e.preventDefault();
  const num = v => v.trim() === '' ? NaN : Number(v);
  const body = {
    weather: { city: $('city').value, latitude: num($('lat').value), longitude: num($('lon').value) },
    mail: { host: $('host').value, port: $('port').value, user: $('user').value, mailbox: $('mailbox').value, pass: $('pass').value, clearPass: $('clearPass').checked },
    calendar: [...document.querySelectorAll('.cal')].map(d => { const [n, u] = d.querySelectorAll('input'); return { name: n.value, ics: u.value }; }).filter(c => c.ics.trim()),
    watchDirs: $('dirs').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean),
  };
  $('msg').textContent = t('saving');
  try {
    const r = await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json(); if (!j.ok) throw Error(j.error);
    fill(j); $('msg').textContent = t('saved');
    setTimeout(status, 4000); setTimeout(status, 15000);
  } catch (err) { $('msg').textContent = t('saveFail') + (LANG === 'zh' && err.message || t('checkInput')); }
};

async function status() {
  try {
    const s = await (await fetch('/api/snapshot')).json();
    $('st').textContent = '';
    for (const [k, n] of Object.entries(t('n'))) {
      const b = s[k] || {}, li = document.createElement('li');
      const off = b.ok && b.configured === false;
      li.className = off ? 'off' : b.ok ? 'ok' : 'bad';
      li.innerHTML = '<i></i>';
      li.append(n + ' — ' + (off ? t('unset') : b.ok ? t('ok') : (LANG === 'zh' && b.error || t('err'))));
      $('st').appendChild(li);
    }
  } catch { $('st').textContent = t('noResp'); }
}
fetch('/api/config').then(r => r.json()).then(fill).catch(() => { $('msg').textContent = t('readFail'); });
applyLang(); setInterval(status, 20000);
$('host').addEventListener('input', showGuide);
