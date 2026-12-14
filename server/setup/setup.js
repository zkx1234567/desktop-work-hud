'use strict';
const $ = id => document.getElementById(id);
const PRESETS = [['QQ 邮箱','imap.qq.com'],['企业微信邮箱','imap.exmail.qq.com'],['163','imap.163.com'],['126','imap.126.com'],
  ['阿里企业邮','imap.qiye.aliyun.com'],['Gmail','imap.gmail.com'],['Outlook / 365','outlook.office365.com'],['iCloud','imap.mail.me.com']];
let hasPass = false;

function calRow(c = {}) {
  const d = document.createElement('div'); d.className = 'cal';
  d.innerHTML = '<input placeholder="名称 Name"><input placeholder="https://… .ics"><button type="button" title="删除">✕</button>';
  const [n, u] = d.querySelectorAll('input'); n.value = c.name || ''; u.value = c.ics || '';
  d.querySelector('button').onclick = () => d.remove();
  $('cals').appendChild(d);
}
function fill(c) {
  $('dir').textContent = String(c.dir).replace(/[\\/]+$/, '');
  const w = c.weather || {};
  $('city').value = w.city || ''; $('lat').value = w.latitude ?? ''; $('lon').value = w.longitude ?? '';
  const m = c.mail || {};
  $('host').value = m.host || ''; $('port').value = m.port || 993; $('user').value = m.user || ''; $('mailbox').value = m.mailbox || 'INBOX';
  hasPass = m.hasPass; $('pass').value = ''; $('clearPass').checked = false;
  $('pass').placeholder = hasPass ? '已保存（留空则不变）Saved — leave empty to keep' : '';
  $('clearPass').parentElement.style.display = hasPass ? '' : 'none';
  $('cals').textContent = ''; (c.calendar || []).forEach(calRow);
  $('dirs').value = (c.watchDirs || []).join('\n');
}
PRESETS.forEach(([n, h]) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = n;
  b.onclick = () => { $('host').value = h; $('port').value = 993; };
  $('presets').appendChild(b);
});
$('addcal').onclick = () => calRow();

async function searchCity() {
  const q = $('cityq').value.trim(); if (!q) return;
  const ul = $('cities'); ul.textContent = '搜索中…';
  try {
    const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=zh&name=' + encodeURIComponent(q));
    const j = await r.json(); ul.textContent = '';
    (j.results || []).forEach(x => {
      const li = document.createElement('li');
      li.textContent = [x.name, x.admin1, x.country].filter(Boolean).join(' · ') + `  (${x.latitude.toFixed(2)}, ${x.longitude.toFixed(2)})`;
      li.onclick = () => { $('city').value = x.name; $('lat').value = x.latitude; $('lon').value = x.longitude; ul.textContent = ''; };
      ul.appendChild(li);
    });
    if (!ul.children.length) ul.textContent = '没有找到，换个写法试试';
  } catch { ul.textContent = '搜索失败（需要联网），也可以直接填纬度经度'; }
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
  $('msg').textContent = '保存中…';
  try {
    const r = await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json(); if (!j.ok) throw Error(j.error);
    fill(j); $('msg').textContent = '已保存，正在重新采集，状态稍后刷新 ✓';
    setTimeout(status, 4000); setTimeout(status, 15000);
  } catch (err) { $('msg').textContent = '保存失败：' + (err.message || '请检查填写内容'); }
};

const NAMES = { agents: 'Agent 进度', office: 'Office 文档', mail: '邮箱', calendar: '日历', weather: '天气', system: '系统状态', todo: '待办', files: '下载与截图' };
async function status() {
  try {
    const s = await (await fetch('/api/snapshot')).json();
    $('st').textContent = '';
    for (const [k, n] of Object.entries(NAMES)) {
      const b = s[k] || {}, li = document.createElement('li');
      const off = b.ok && b.configured === false;
      li.className = off ? 'off' : b.ok ? 'ok' : 'bad';
      li.innerHTML = '<i></i>';
      li.append(n + ' — ' + (off ? '未设置' : b.ok ? '正常' : (b.error || '出错')));
      $('st').appendChild(li);
    }
  } catch { $('st').textContent = '服务没有响应'; }
}
fetch('/api/config').then(r => r.json()).then(fill).catch(() => { $('msg').textContent = '读取设置失败'; });
status(); setInterval(status, 20000);
