'use strict';
const $ = id => document.getElementById(id);
const PRESETS = [['Gmail','Gmail','imap.gmail.com'],['Outlook / 365','Outlook / 365','outlook.office365.com'],['iCloud','iCloud','imap.mail.me.com'],['Yahoo','Yahoo','imap.mail.yahoo.com'],
  ['QQ 邮箱','QQ Mail','imap.qq.com'],['企业微信邮箱','Tencent Exmail','imap.exmail.qq.com'],['163','163','imap.163.com'],['126','126','imap.126.com'],['阿里企业邮','Alibaba Mail','imap.qiye.aliyun.com']];
let hasPass = false;
const I18N = {
  zh: { sub: '本机服务设置', lead1: '这里的设置只保存在你自己的电脑上', lead2: '，不会上传到任何地方。邮箱密码只发给你填写的邮件服务器。',
    status: '运行状态', weather: '天气', search: '搜索', city: '城市', lat: '纬度', lon: '经度', cityq: '输入城市名搜索，例如 上海',
    weatherHint: '天气来自 Open-Meteo，免费、无需账号。清空纬度经度即关闭。', mail: '邮箱（IMAP）', host: '服务器', port: '端口', user: '账号', mailbox: '文件夹',
    pass: '授权码 / 应用专用密码', mailHint: 'QQ、163、Gmail、Outlook 等都要先在邮箱网页版的设置里开启 IMAP，并生成"授权码 / 应用专用密码"，不要填登录密码。DeskHUD 只读取最近邮件的标题，不会改动或发送邮件。',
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
    pass: 'App password', mailHint: 'Gmail, Outlook, iCloud, QQ etc. require IMAP to be enabled and an app password to be generated in the web mail settings — do not use your login password. DeskHUD only reads recent subject lines; it never changes or sends mail.',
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
  status();
}
document.querySelectorAll('#langsw button').forEach(b => b.onclick = () => { LANG = b.dataset.l; localStorage.setItem('deskhud.setup.lang', LANG); applyLang(); });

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
}
PRESETS.forEach(([zh, en, h]) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = LANG === 'en' ? en : zh;
  b.onclick = () => { $('host').value = h; $('port').value = 993; };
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
