/* 桌面办公仪表盘 前端：取数（本机服务 / 演示数据）→ 渲染各面板 */
(() => {
'use strict';
const qs = new URLSearchParams(location.search);
const $ = (s, r = document) => r.querySelector(s);
const STR = window.DESK_STRINGS || { zh: {}, en: {} };
const DEMO_RAW = window.DESK_DEMO || null;

/* ---------------- 状态与配置 ---------------- */
const P = {                      // 可被 WE 属性覆盖
  theme: 'auto', lang: 'zh', accent: '122,162,255', bgimage: '', bgdim: 0.45, panelopacity: 0.62,
  uiscale: 1, reserve: 150, bottom: 48, glass: true, animbg: false, demo: false, port: 8996,
  workstart: '09:00', workend: '18:00', lunchstart: '12:00', lunchend: '13:30', workdays: 5,
  focusmin: 25, breakmin: 5, reminders: true, flute: 66, bgfps: 30,
  show: { calendar: true, todo: true, office: true, agents: true, weather: true, focus: true, mail: true, system: true, files: true },
};
const S = { data: null, live: false, es: null, retry: null, netHist: [], cpuHist: [], seenSys: new WeakSet() };
const store = {
  get(k, d) { try { const v = localStorage.getItem('deskhud.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('deskhud.' + k, JSON.stringify(v)); } catch {} },
};

function t(k, vars) {
  let s = (STR[P.lang] || {})[k];
  if (s == null) s = (STR.zh || {})[k];
  if (s == null) s = k;
  if (vars) s = String(s).replace(/\{(\w+)\}/g, (m, n) => (vars[n] != null ? vars[n] : m));
  return s;
}
const tl = k => (STR[P.lang] || {})[k] || (STR.zh || {})[k] || [];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s).trim()); return m ? +m[1] * 60 + +m[2] : null; };
function dur(min) {
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60), m = min % 60;
  if (P.lang === 'en') return h ? `${h}h ${pad(m)}m` : `${m}m`;
  return h ? `${h} 小时 ${pad(m)} 分` : `${m} 分钟`;
}
function ago(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const s = (Date.now() - d) / 1000;
  if (s < 60) return t('ago.now');
  if (s < 3600) return t('ago.min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('ago.hour', { n: Math.floor(s / 3600) });
  return t('ago.day', { n: Math.floor(s / 86400) });
}
function bytes(n) {
  if (n == null) return '';
  const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return (n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1)) + ' ' + u[i];
}
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/* ---------------- 演示数据：相对时间 → 绝对时间 ---------------- */
function resolveDemo(o, now = new Date()) {
  if (typeof o === 'string' && o[0] === '@') {
    let m = /^@day([+-]\d+)(?:\s+(\d{1,2}):(\d{2}))?$/.exec(o);
    if (m) { const d = new Date(now); d.setDate(d.getDate() + +m[1]); d.setHours(+(m[2] || 0), +(m[3] || 0), 0, 0); return d.toISOString(); }
    const re = /([+-]\d+(?:\.\d+)?)([smhd])/g; let ms = 0, hit = false;
    while ((m = re.exec(o))) { hit = true; ms += +m[1] * { s: 1e3, m: 6e4, h: 3.6e6, d: 8.64e7 }[m[2]]; }
    return hit ? new Date(now.getTime() + ms).toISOString() : o;
  }
  if (Array.isArray(o)) return o.map(x => resolveDemo(x, now));
  if (o && typeof o === 'object') { const r = {}; for (const k in o) r[k] = resolveDemo(o[k], now); return r; }
  return o;
}
function demoSnapshot() { const raw = (P.lang === 'en' && window.DESK_DEMO_EN) || DEMO_RAW; return raw ? resolveDemo(JSON.parse(JSON.stringify(raw))) : {}; }

/* ---------------- 取数 ---------------- */
const base = () => (location.protocol.startsWith('http') && +location.port === +P.port) ? '' : `http://127.0.0.1:${P.port}`;
async function api(path, opt) {
  const r = await fetch(base() + path, Object.assign({ cache: 'no-store' }, opt));
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
function setConn() {
  const c = $('#conn');
  c.className = S.live ? 'live' : 'off';
  c.innerHTML = `<i class="dot"></i>${esc(S.live ? t('status.live') : (P.demo ? t('status.demo') : t('status.offline')))}`;
  if (SET.open && SET.tab === 'data') renderSettings();
  const need = !S.live && !P.demo && S.tried;
  document.body.classList.toggle('onboarding', need);
  const ob = $('#onboard');
  if (need && (ob.hidden || ob.dataset.lang !== P.lang)) renderOnboard();
  ob.hidden = !need;
  $('#install').hidden = true;
  placeHandles();
}
/* 未连接本机服务时的引导卡：连接步骤 + 教程（不显示演示数据） */
const TUTORIAL_URL = 'https://github.com/zkx1234567/desktop-work-hud#readme';
function renderOnboard() {
  const ob = $('#onboard'); ob.dataset.lang = P.lang;
  const steps = [1, 2, 3, 4].map(i => `<li><i>${i}</i><div><b>${esc(t('onb.s' + i))}</b><span>${esc(t('onb.s' + i + 'd'))}</span>${i === 1 ? `<div class="onb-get"><a class="dl" data-act="dl" href="${DL_URL}" target="_blank" rel="noopener">${esc(t('status.copyLink'))}</a><span class="manual">${esc(t('onb.manual'))} <code>${SHORT_URL}</code></span></div>` : ''}</div></li>`).join('');
  ob.innerHTML = `<div class="onb">
    <div class="onb-hd"><span class="onb-ico">⌁</span><div><h2>${esc(t('onb.title'))}</h2><p>${esc(t('onb.lead'))}</p></div></div>
    <ol>${steps}</ol>
    <div class="onb-ft">
      <div><b>${esc(t('onb.tutorial'))}</b><span>${esc(t('onb.tutorialDesc'))}</span><a class="ghost" data-act="tut" href="${TUTORIAL_URL}" target="_blank" rel="noopener">${esc(t('onb.copyTutorial'))}</a></div>
      <div><b>${esc(t('onb.demo'))}</b><span>${esc(t('onb.demoDesc'))}</span></div>
    </div>
    <div class="onb-wait"><i class="dot"></i>${esc(t('onb.waiting', { port: P.port }))}</div>
  </div>`;
  ob.querySelector('[data-act="dl"]').onclick = copyDownload;
  ob.querySelector('[data-act="tut"]').onclick = e => copyText(e, TUTORIAL_URL);
}
function useDemo() {
  S.live = false; S.data = demoSnapshot(); setConn(); renderAll();
}
async function connect() {
  clearTimeout(S.retry);
  if (S.es) { S.es.close(); S.es = null; }
  if (P.demo) { useDemo(); return; }
  try {
    const snap = await api('/api/snapshot');
    S.data = snap; S.live = true; setConn(); renderAll();
    if (qs.has('nosse')) return;
    const es = new EventSource(base() + '/api/stream'); S.es = es;
    es.addEventListener('snapshot', e => { try { S.data = JSON.parse(e.data); renderAll(); } catch {} });
    for (const k of ['office', 'mail', 'agents', 'calendar', 'todo', 'system', 'weather', 'files']) {
      es.addEventListener(k, e => { try { S.data[k] = JSON.parse(e.data); render(k); } catch {} });
    }
    es.onerror = () => { if (es.readyState === 2) { S.es = null; S.retry = setTimeout(connect, 3000); } };
  } catch {
    S.tried = true;
    if (S.live || !S.data || Object.keys(S.data).length) { S.live = false; S.data = {}; renderAll(); }
    setConn();
    S.retry = setTimeout(connect, 5000);
  }
}
async function post(path, body) {
  if (!S.live) { toast(t('status.demo')); return null; }
  try { return await api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : '{}' }); }
  catch { toast(t('status.offline')); return null; }
}

/* ---------------- 时钟 / 工作日 ---------------- */
// 节气（21 世纪通式 [Y*D+C]-L）
const TERM_C = [5.4055, 20.12, 3.87, 18.73, 5.63, 20.646, 4.81, 20.1, 5.52, 21.04, 5.678, 21.37, 7.108, 22.83, 7.5, 23.13, 7.646, 23.042, 8.318, 23.438, 7.438, 22.36, 7.18, 21.94];
const TERM_ZH = ['小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至', '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至'];
function termDate(year, i) {
  const y = year % 100, L = i < 4 ? Math.floor((y - 1) / 4) : Math.floor(y / 4);
  return new Date(year, Math.floor(i / 2), Math.floor(y * 0.2422 + TERM_C[i]) - L);
}
function solarTerm(now) {
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (let yy = now.getFullYear(); yy <= now.getFullYear() + 1; yy++) for (let i = 0; i < 24; i++) {
    const d = termDate(yy, i), diff = Math.round((d - d0) / 8.64e7);
    if (diff >= 0) return { name: termName(i), days: diff };
  }
  return null;
}
function termName(i) {
  if (P.lang === 'zh') return TERM_ZH[i];
  const arr = tl('solar'); // 从立春开始
  return Array.isArray(arr) && arr.length === 24 ? arr[(i + 22) % 24] : TERM_ZH[i];
}
let lunarFmt = null;
function lunar(d) {
  try {
    lunarFmt = lunarFmt || new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' });
    const parts = lunarFmt.formatToParts(d);
    const mon = (parts.find(p => p.type === 'month') || {}).value || '';
    const day = +((parts.find(p => p.type === 'day') || {}).value || 0);
    const D = ['初一','初二','初三','初四','初五','初六','初七','初八','初九','初十','十一','十二','十三','十四','十五','十六','十七','十八','十九','二十','廿一','廿二','廿三','廿四','廿五','廿六','廿七','廿八','廿九','三十'];
    return mon.replace('十一月', '冬月').replace('十二月', '腊月').replace(/^一月/, '正月') + (D[day - 1] || '');
  } catch { return ''; }
}
function greet(h) {
  return t(h < 6 ? 'greet.night' : h < 9 ? 'greet.dawn' : h < 11.5 ? 'greet.morning' : h < 13.5 ? 'greet.noon' : h < 18 ? 'greet.afternoon' : h < 22 ? 'greet.evening' : 'greet.night');
}
function workInfo(now) {
  const dow = (now.getDay() + 6) % 7; // 周一=0
  const ws = toMin(P.workstart) ?? 540, we = toMin(P.workend) ?? 1080;
  const ls = toMin(P.lunchstart), le = toMin(P.lunchend);
  const cur = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const isWork = dow < P.workdays;
  const lunchLen = (ls != null && le != null && le > ls) ? le - ls : 0;
  const total = we - ws - lunchLen;
  const worked = Math.max(0, Math.min(cur, we) - ws) - (lunchLen ? Math.max(0, Math.min(cur, le) - ls) : 0);
  let label, val = '';
  if (!isWork) label = t('work.weekend');
  else if (cur < ws) { label = t('work.before', { t: '' }).trim(); val = dur(ws - cur); }
  else if (lunchLen && cur >= ls && cur < le) { label = t('work.lunch'); val = dur(le - cur); }
  else if (cur < we) { label = t('work.toGo', { t: '' }).trim(); val = dur(we - cur); }
  else if (cur < we + 240) { label = t('work.overtime', { t: '' }).trim(); val = dur(cur - we); }
  else label = t('work.over');
  const pct = isWork ? Math.max(0, Math.min(1, worked / total)) : 0;
  return { dow, ws, we, ls, le, cur, isWork, pct, label, val, span: we - ws };
}
function renderClock() {
  const el = $('#p-clock'), now = new Date();
  const wdz = ['日', '一', '二', '三', '四', '五', '六'], wde = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const date = P.lang === 'en'
    ? `<b>${now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</b><br>${wde[now.getDay()]} · ${now.getFullYear()}`
    : `<b>${now.getMonth() + 1}月${now.getDate()}日 星期${wdz[now.getDay()]}</b><br>农历${esc(lunar(now))}`;
  const st = solarTerm(now);
  const term = st ? (st.days === 0 ? (P.lang === 'en' ? `Today: ${st.name}` : `今日${st.name}`) : (P.lang === 'en' ? `${st.days}d to ${st.name}` : `距${st.name} ${st.days} 天`)) : '';
  const w = workInfo(now);
  const L = x => ((x - w.ws) / w.span * 100).toFixed(2) + '%';
  const lunch = (w.ls != null && w.le > w.ls) ? `<span class="lunch" style="left:${L(w.ls)};width:${((w.le - w.ls) / w.span * 100).toFixed(2)}%"></span>` : '';
  const nowPos = w.isWork && w.cur >= w.ws && w.cur <= w.we ? `<span class="now" style="left:${L(w.cur)}"></span>` : '';
  const days = P.lang === 'en' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['一', '二', '三', '四', '五', '六', '日'];
  const week = days.slice(0, Math.max(5, P.workdays)).map((d, i) => `<span class="${i < w.dow ? 'past' : i === w.dow ? 'today' : ''}">${d}</span>`).join('');
  el.innerHTML = `
    <div class="clk-row"><div class="clk-time">${pad(now.getHours())}:${pad(now.getMinutes())}<span class="sec">${pad(now.getSeconds())}</span></div>
    <div class="clk-date">${date}</div></div>
    <div class="clk-greet">${esc(greet(now.getHours() + now.getMinutes() / 60))}<span class="term">${esc(term)}</span></div>
    <div class="work"><div class="work-top"><span>${esc(w.label)}</span><b>${esc(w.val)}</b></div>
      <div class="bar"><i style="width:${(w.pct * 100).toFixed(1)}%"></i>${lunch}${nowPos}</div>
      <div class="week">${week}</div></div>`;
}

/* ---------------- 日程 ---------------- */
function renderCal() {
  const el = $('#p-cal'), c = S.data && S.data.calendar;
  const head = `<h2>${esc(t('cal.title'))}<span class="sp"></span></h2>`;
  if (!c || !c.ok) { el.innerHTML = head + `<div class="empty">${esc(t('cal.empty'))}</div>`; return; }
  const now = new Date(), tom = new Date(now); tom.setDate(tom.getDate() + 1);
  const evs = (c.events || []).map(e => Object.assign({}, e, { s: new Date(e.start), e2: new Date(e.end || e.start) })).filter(e => !isNaN(e.s)).sort((a, b) => (b.allDay - a.allDay) || (a.s - b.s));
  const next = evs.filter(e => !e.allDay && e.e2 > now).sort((a, b) => a.s - b.s)[0];
  let nx = '';
  if (next) {
    const mins = (next.s - now) / 6e4;
    const cd = mins <= 0 ? t('cal.now') : mins < 60 ? t('cal.inMin', { n: Math.ceil(mins) }) : mins < 24 * 60 ? t('cal.inHour', { n: (mins / 60).toFixed(mins < 600 ? 1 : 0) }) : '';
    if (sameDay(next.s, now) || mins < 24 * 60) nx = `<div class="next"><div class="cd">${esc(cd)}</div><div class="nt"><b>${esc(next.title)}</b><span>${hm(next.s)}–${hm(next.e2)}${next.location ? ' · ' + esc(next.location) : ''}</span></div></div>`;
  } else nx = `<div class="next"><div class="nt"><b>${esc(t('cal.free'))}</b></div></div>`;
  const row = e => {
    const cls = e.allDay ? '' : e.e2 <= now ? 'past' : e.s <= now ? 'now' : '';
    const col = `hsl(${hash(e.source || e.title) % 360} 70% 62%)`;
    return `<div class="ev ${cls}"><span class="tm">${e.allDay ? esc(t('cal.allDay')) : hm(e.s)}</span><span class="cb" style="background:${col}"></span><span class="ti">${esc(e.title)}${e.location ? `<small>${esc(e.location)}</small>` : ''}</span></div>`;
  };
  const today = evs.filter(e => sameDay(e.s, now) || (e.allDay && e.s <= now && e.e2 > now));
  const tmr = evs.filter(e => sameDay(e.s, tom));
  let list = '', placed = false;
  for (const e of today) {
    if (!placed && !e.allDay && e.s > now) { list += '<div class="nowline"></div>'; placed = true; }
    list += row(e);
  }
  if (!placed && today.length) list += '<div class="nowline"></div>';
  if (!today.length) list += `<div class="empty">${esc(t('cal.empty'))}</div>`;
  if (tmr.length) list += `<div class="evday">${esc(t('cal.tomorrow'))}</div>` + tmr.map(row).join('');
  el.innerHTML = head + nx + `<div class="evs">${list}</div>`;
}

/* ---------------- 待办 ---------------- */
function renderTodo() {
  const el = $('#p-todo'), d = S.data && S.data.todo;
  const items = (d && d.items) || [];
  const left = items.filter(i => !i.done).length;
  const head = `<h2>${esc(t('todo.title'))}<span class="badge">${esc(t('todo.left', { n: left }))}</span><span class="sp"></span><button class="lnk" data-act="todo-edit">${esc(t('todo.edit'))}</button></h2>`;
  if (!items.length) { el.innerHTML = head + `<div class="empty">${esc(t('todo.empty'))}</div>`; return; }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const sorted = items.slice().sort((a, b) => (a.done - b.done) || String(a.due || '9').localeCompare(String(b.due || '9')));
  el.innerHTML = head + `<div class="todos">${sorted.slice(0, 9).map(i => {
    let due = '';
    if (i.due) {
      const dd = new Date(i.due + (String(i.due).length <= 10 ? 'T00:00' : ''));
      const od = !i.done && dd < today;
      due = `<span class="${od ? 'od' : ''}">${esc(od ? t('todo.overdue') : '')} ${esc((dd.getMonth() + 1) + '/' + dd.getDate())}</span>`;
    }
    return `<div class="td ${i.done ? 'done' : ''}" data-act="todo" data-line="${+i.line}"><span class="ck"></span><span class="tx">${esc(i.text)}${i.tag ? `<span class="tag">#${esc(i.tag)}</span>` : ''}</span><span class="meta">${due}</span></div>`;
  }).join('')}</div>`;
}

/* ---------------- 文档 ---------------- */
const KIND_LETTER = { word: 'W', excel: 'X', ppt: 'P', pdf: 'PDF', other: '·' };
function kindOf(d) {
  if (d.kind) return d.kind;
  const e = (d.ext || '').toLowerCase();
  return /docx?|rtf|odt|md|txt/.test(e) ? 'word' : /xlsx?|csv|ods/.test(e) ? 'excel' : /pptx?|odp/.test(e) ? 'ppt' : e === 'pdf' ? 'pdf' : 'other';
}
const isNum = v => v !== '' && v != null && !isNaN(+String(v).replace(/[,¥$%\s]/g, ''));
function spark(vals, w = 200, h = 60) {
  vals = (vals || []).map(v => +String(v).replace(/[,¥$%\s]/g, '')).filter(v => isFinite(v));
  if (vals.length < 2) return '';
  const mn = Math.min(...vals), mx = Math.max(...vals), r = mx - mn || 1;
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 6 - ((v - mn) / r) * (h - 16)]);
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${line} L${w} ${h} L0 ${h}Z" fill="rgba(var(--excel),.15)"/><path d="${line}" fill="none" stroke="rgb(var(--excel))" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}
function pageWord(p, hero) {
  if (!p) return pagePlain();
  const heads = (p.headings || []).slice(0, hero ? 8 : 4);
  const paras = (p.paragraphs || []).slice(0, hero ? 6 : 3);
  let body = '', hi = 0;
  // 标题与段落交替铺排，看起来像真实页面
  for (let i = 0; i < Math.max(heads.length, paras.length); i++) {
    if (heads[hi] && (i % 1 === 0)) { const h = heads[hi++]; body += `<div class="h ${h.level > 1 ? 'h2' : ''}">${esc(h.text)}</div>`; }
    if (paras[i]) body += `<p>${esc(paras[i])}</p>`;
  }
  const st = [p.words ? t('office.words', { n: (+p.words).toLocaleString() }) : '', p.pages ? t('office.pages', { n: p.pages }) : ''].filter(Boolean).join(' · ');
  return `<div class="pg-word"><div class="t">${esc(p.title || '')}</div>${body}</div><div class="fade"></div><div class="stat">${esc(st)}</div>`;
}
function pageExcel(p, hero) {
  if (!p || !p.grid) return pagePlain();
  const rows = p.grid.slice(0, hero ? 12 : 7), cols = hero ? 6 : 4;
  const tb = rows.map((r, ri) => `<tr><td class="rh">${ri + 1}</td>${Array.from({ length: cols }, (_, ci) => { const v = r[ci] == null ? '' : r[ci]; return `<td class="${ri && isNum(v) ? 'n' : ''}">${esc(v)}</td>`; }).join('')}</tr>`).join('');
  const sp = p.series && p.series.values && p.series.values.length > 2 ? `<div class="spark"><span>${esc(p.series.name || '')}</span>${spark(p.series.values)}</div>` : '';
  const tabs = (p.sheets || []).slice(0, 4).map(s => `<span class="${s === (p.activeSheet || p.sheets[0]) ? 'on' : ''}">${esc(s)}</span>`).join('');
  return `<div class="pg-excel"><table>${tb}</table>${sp}</div><div class="pg-tabs">${tabs}</div>`;
}
function pagePpt(p, hero, d) {
  if (!p) return pagePlain();
  const s0 = (p.slides || [])[0] || {};
  const thumb = p.thumb && S.live ? `<img src="${esc(base() + p.thumb)}" alt="">` : '';
  const slide = `<div class="slide">${thumb || `<span class="bar-l"></span><div class="st">${esc(s0.title || d.name)}</div><ul>${(s0.bullets || []).slice(0, 3).map(b => `<li>${esc(b)}</li>`).join('')}</ul>`}<span class="no">1 / ${+p.slideCount || (p.slides || []).length || 1}</span></div>`;
  const n = Math.min(5, +p.slideCount || (p.slides || []).length);
  const film = `<div class="pg-film">${Array.from({ length: Math.max(n, 1) }, (_, i) => `<span class="${i ? '' : 'on'}"></span>`).join('')}</div>`;
  const outline = `<div class="outline">${(p.slides || []).slice(0, hero ? 10 : 4).map((s, i) => `<div><b>${i + 1}</b>${esc(s.title || '')}</div>`).join('')}</div>`;
  return `<div class="pg-ppt">${slide}${hero ? film : ''}${outline}</div>`;
}
function pagePdf(p) {
  const lines = Array.from({ length: 14 }, (_, i) => `<i style="width:${60 + (hash('l' + i) % 40)}%"></i>`).join('');
  return `<div class="pg-pdf"><i class="t"></i>${lines}</div><div class="fade"></div><div class="big">${p && p.pages ? esc(t('office.pages', { n: p.pages })) : 'PDF'}</div>`;
}
function pagePlain() { return pagePdf(null).replace('>PDF<', '><'); }
const PAPERS = {
  word: [['letter', 'dogear'], ['kraft', 'tape'], ['grid', 'clip'], ['memo', 'tape']],
  excel: [['ledger', ''], ['graph', 'clip'], ['night', '']],
  ppt: [['keynote', ''], ['editorial', 'tape'], ['sunset', '']],
  pdf: [['stamp', 'seal'], ['news', 'mast']],
  other: [['letter', 'dogear']],
};
function paperOf(d, k) { const L = PAPERS[k] || PAPERS.other; return L[hash(d.id || d.name) % L.length]; }
function decoHtml(deco) {
  if (deco === 'tape') return '<span class="deco tape"></span>';
  if (deco === 'clip') return '<span class="deco clip"></span>';
  if (deco === 'holes') return '<span class="deco holes"></span>';
  if (deco === 'seal') return `<span class="deco seal">${P.lang === 'en' ? 'FILED' : '已归档'}</span>`;
  if (deco === 'mast') return '<span class="deco mast">The Daily Brief</span>';
  return '';
}
function docCard(d, hero) {
  const k = kindOf(d), p = d.preview;
  const [paper, deco] = paperOf(d, k);
  const inner = k === 'word' ? pageWord(p, hero) : k === 'excel' ? pageExcel(p, hero) : k === 'ppt' ? pagePpt(p, hero, d) : pagePdf(p);
  return `<div class="doc k-${k} ${hero ? 'hero' : ''} ${d.exists === false ? 'missing' : ''}" data-act="open" data-id="${esc(d.id)}" title="${esc((d.dir ? d.dir + '\\' : '') + d.name)}">
    <div class="sheet v-${paper} ${deco === 'dogear' ? 'dogear' : ''}">${inner}${decoHtml(deco)}</div>
    <button class="rv" data-act="reveal" data-id="${esc(d.id)}">${esc(t('office.reveal'))}</button>
    <div class="cap"><span class="kb">${KIND_LETTER[k] === 'PDF' ? 'P' : KIND_LETTER[k]}</span><span class="nm">${esc(d.name)}</span><span class="ag">${esc(ago(d.accessed || d.modified))}</span></div></div>`;
}
function renderOffice() {
  const el = $('#p-office'), o = S.data && S.data.office;
  const list = ((o && o.recent) || []).filter(d => d.exists !== false);
  const cnt = { word: 0, excel: 0, ppt: 0, pdf: 0 };
  list.forEach(d => { const k = kindOf(d); if (k in cnt) cnt[k]++; });
  const chips = ['word', 'excel', 'ppt', 'pdf'].filter(k => cnt[k]).map(k => `<span class="lnk k-${k}" style="color:rgb(var(--k))">${esc(t('kind.' + k))} ${cnt[k]}</span>`).join('');
  const head = `<h2>${esc(t('office.title'))}<span class="sp"></span>${chips}</h2>`;
  if (!list.length) { el.innerHTML = head + `<div class="empty">${esc(t('office.empty'))}</div>`; return; }
  el.innerHTML = head + `<div class="docs">${docCard(list[0], true)}<div class="docs-small">${list.slice(1, 7).map(d => docCard(d, false)).join('')}</div></div>`;
}

/* ---------------- Agent ---------------- */
const AGENTS = ['claude', 'codex', 'agy'];
const STATE_RANK = { working: 0, waiting: 1, error: 2, idle: 3 };
/* Agent 图标：原创的简化标记（不是官方 logo），只用各自的品牌色系区分
   claude：橙色圆角方块 + 白色像素小螃蟹；codex：青绿色方块 + 六角框与光标 */
/* Claude Code：橙色底上的白色像素小螃蟹（原创像素画）；眼睛用深色 */
const CRAB_SVG = '<svg class="aico" viewBox="0 0 24 24" shape-rendering="crispEdges"><rect width="24" height="24" rx="7" fill="rgb(217,119,87)" shape-rendering="auto"/><rect x="4.50" y="4.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="6.00" y="4.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="16.50" y="4.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="18.00" y="4.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="3.00" y="5.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="6.00" y="5.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="16.50" y="5.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="19.50" y="5.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="3.00" y="7.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="4.50" y="7.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="6.00" y="7.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="16.50" y="7.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="18.00" y="7.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="19.50" y="7.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="4.50" y="8.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="9.00" y="8.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="10.50" y="8.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="12.00" y="8.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="13.50" y="8.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="18.00" y="8.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="6.00" y="10.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="7.50" y="10.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="9.00" y="10.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="10.50" y="10.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="12.00" y="10.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="13.50" y="10.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="15.00" y="10.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="16.50" y="10.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="4.50" y="11.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="6.00" y="11.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="7.50" y="11.65" width="1.5" height="1.5" fill="#2a1611"/><rect x="9.00" y="11.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="10.50" y="11.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="12.00" y="11.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="13.50" y="11.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="15.00" y="11.65" width="1.5" height="1.5" fill="#2a1611"/><rect x="16.50" y="11.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="18.00" y="11.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="3.00" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="4.50" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="6.00" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="7.50" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="9.00" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="10.50" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="12.00" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="13.50" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="15.00" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="16.50" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="18.00" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="19.50" y="13.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="4.50" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="6.00" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="7.50" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="9.00" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="10.50" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="12.00" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="13.50" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="15.00" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="16.50" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="18.00" y="14.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="6.00" y="16.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="7.50" y="16.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="9.00" y="16.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="10.50" y="16.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="12.00" y="16.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="13.50" y="16.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="15.00" y="16.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="16.50" y="16.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="4.50" y="17.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="7.50" y="17.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="15.00" y="17.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="18.00" y="17.65" width="1.5" height="1.5" fill="#fff4ec"/><rect x="3.00" y="19.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="7.50" y="19.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="15.00" y="19.15" width="1.5" height="1.5" fill="#fff4ec"/><rect x="19.50" y="19.15" width="1.5" height="1.5" fill="#fff4ec"/></svg>';
/* Antigravity：用户提供的头像（白底圆形、彩色四角星 + 橘猫），96px PNG 内嵌；源文件 tools/assets/agy-icon.png */
const AGY_PNG = 'data:image/png;base64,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';
function agentIcon(k) {
  if (k === 'claude') return CRAB_SVG;
  if (k === 'codex') return '<svg class="aico" viewBox="0 0 24 24"><rect width="24" height="24" rx="7" fill="rgb(18,150,120)"/>'
    + '<path d="M12 4.6l6.4 3.7v7.4L12 19.4l-6.4-3.7V8.3z" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round" opacity=".9"/>'
    + '<path d="M9.6 10.2l2.2 1.8-2.2 1.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
    + '<path d="M12.9 14h2" stroke="#d6fff3" stroke-width="1.8" stroke-linecap="round"/></svg>';
  if (k === 'agy') return '<img class="aico round" alt="" src="' + AGY_PNG + '">';
  return '<svg class="aico" viewBox="0 0 24 24"><rect width="24" height="24" rx="7" fill="rgba(128,128,128,.5)"/></svg>';
}
const MICRO = {
  calls: '<svg viewBox="0 0 16 16"><path d="M10.5 2.5a3.2 3.2 0 0 0-3 4.3L2.8 11.5a1.2 1.2 0 0 0 1.7 1.7l4.7-4.7a3.2 3.2 0 0 0 4.3-3l-1.9 1.9-1.6-.4-.4-1.6z" fill="currentColor"/></svg>',
  turns: '<svg viewBox="0 0 16 16"><path d="M3 6.5a5 5 0 0 1 9-1.8M13 9.5a5 5 0 0 1-9 1.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M12.6 2.2v2.9H9.7M3.4 13.8v-2.9h2.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  time: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8.5" r="5.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 5.6v3.2l2 1.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
};
function renderAgents() {
  const el = $('#p-agents'), a = S.data && S.data.agents;
  const run = (a && a.running) || {};
  const ss = ((a && a.sessions) || []).slice();
  const cnt = k => ss.filter(x => x.agent === k).length, busy = k => ss.some(x => x.agent === k && x.state === 'working');
  const runHtml = AGENTS.map(k => '<span class="abadge a-' + k + ' ' + (run[k] ? 'on' : '') + ' ' + (cnt(k) ? 'has' : '') + ' ' + (busy(k) ? 'busy' : '') + '" title="' + esc(t('agent.' + k)) + ' · ' + esc(run[k] ? t('agents.running') : t('agents.offline')) + '">'
    + agentIcon(k) + '<span class="bn">' + esc(t('agent.' + k)) + '</span><span class="bc">' + (cnt(k) || (run[k] ? '●' : '–')) + '</span></span>').join('');
  const head = '<h2>' + esc(t('agents.title')) + '<span class="sp"></span><span class="run">' + runHtml + '</span></h2>';
  if (!ss.length) { el.innerHTML = head + '<div class="empty agempty"><span class="trio">' + AGENTS.map(agentIcon).join('') + '</span>' + esc(t('agents.empty')) + '</div>'; return; }
  const groups = new Map();
  const GENERIC = /^(web|src|server|client|app|docs?|tools|proto|scripts?|we|build|dist|lib|test|tests|frontend|backend)$/i;
  const projOf = s => { if (!s.cwd) return s.project || s.title || '—'; const parts = String(s.cwd).split(/[\\/]+/).filter(Boolean); let i = parts.length - 1; while (i > 0 && GENERIC.test(parts[i])) i--; return parts[i] || s.project || '—'; };
  for (const s of ss) { const k = projOf(s); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
  const arr = [...groups.entries()].map(([name, list]) => {
    list.sort((x, y) => (STATE_RANK[x.state] ?? 9) - (STATE_RANK[y.state] ?? 9) || new Date(y.updatedAt) - new Date(x.updatedAt));
    return { name, list, top: list[0], upd: Math.max(...list.map(s => +new Date(s.updatedAt) || 0)) };
  }).sort((x, y) => (STATE_RANK[x.top.state] ?? 9) - (STATE_RANK[y.top.state] ?? 9) || y.upd - x.upd).slice(0, 4);
  el.innerHTML = head + '<div class="projs n' + arr.length + '">' + arr.map(projCard).join('') + '</div>';
}
function projCard(g) {
  const s = g.top, agents = [...new Set(g.list.map(x => x.agent))];
  const stack = agents.map(k => { const best = g.list.find(x => x.agent === k); return '<span class="mini a-' + esc(k) + '" title="' + esc(t('agent.' + k)) + ' · ' + esc(t('state.' + best.state)) + '">' + agentIcon(k) + '<i class="st-dot st-' + esc(best.state) + '"></i></span>'; }).join('');
  const plan = (s.plan || []);
  let planHtml = '';
  if (plan.length) {
    const done = plan.filter(p => p.status === 'completed').length, pct = Math.round(done / plan.length * 100);
    const ci = Math.max(0, plan.findIndex(p => p.status !== 'completed'));
    const from = Math.max(0, Math.min(ci - 1, plan.length - 3));
    const vis = plan.slice(from, from + 2);
    const segs = plan.map(p => '<i class="' + esc(p.status) + '"></i>').join('');
    planHtml = '<div class="plan"><div class="pb"><span class="segs">' + segs + '</span><span class="pn">' + done + '/' + plan.length + '</span></div>'
      + vis.map(p => '<div class="st ' + esc(p.status) + '"><span class="mk">' + (p.status === 'completed' ? '✓' : p.status === 'in_progress' ? '' : '') + '</span><span>' + esc(p.content) + '</span></div>').join('') + '</div>';
  }
  const lt = String(s.lastTool || '').replace(/^mcp__[^_]+(?:_[^_]+)*?__/, ''), ti = lt.indexOf(':');
  const tool = lt ? '<div class="tool"><span class="pr">❯</span><b>' + esc(ti > 0 ? lt.slice(0, ti) : lt) + '</b><span class="arg">' + esc(ti > 0 ? lt.slice(ti + 1) : '') + '</span>' + (s.state === 'working' ? '<span class="cur"></span>' : '') + '</div>' : '';
  const txt = s.lastText ? '<div class="lasttxt">' + esc(s.lastText) + '</div>' : '';
  const others = g.list.slice(1, plan.length ? 1 : 3).map(o => '<div class="a-' + esc(o.agent) + '">' + agentIcon(o.agent) + '<span>' + esc(o.title || o.lastText || '') + '</span><i class="st-dot st-' + esc(o.state) + '"></i></div>').join('');
  const d = (new Date(s.updatedAt) - new Date(s.startedAt)) / 6e4;
  return '<div class="proj a-' + esc(s.agent) + ' s-' + esc(s.state) + '">'
    + '<div class="hd"><span class="lead">' + agentIcon(s.agent) + '</span><div class="nmw"><span class="nm">' + esc(g.name) + '</span>'
    + '<span class="sub"><i class="st-dot st-' + esc(s.state) + '"></i><b>' + esc(t('state.' + s.state)) + '</b> · ' + esc(ago(s.updatedAt))
    + '<span class="m" title="' + esc(t('agents.toolCalls', { n: s.toolCalls || 0 })) + '">' + MICRO.calls + (s.toolCalls || 0) + '</span>'
    + '<span class="m" title="' + esc(t('agents.turns', { n: s.turns || 0 })) + '">' + MICRO.turns + (s.turns || 0) + '</span>'
    + (isFinite(d) && d > 0 ? '<span class="m" title="' + esc(t('agents.duration')) + '">' + MICRO.time + esc(dur(d)) + '</span>' : '') + '</span></div>'
    + '<span class="sp"></span><span class="stack">' + stack + '</span></div>'
    + '<div class="ttl">' + esc(String(s.title || '').replace(/^#+\s*/, '')) + '</div>'
    + planHtml + tool + txt
    + (others ? '<div class="others">' + others + '</div>' : '')
    + '</div>';
}

/* ---------------- 天气 ---------------- */
function wxIcon(code, night) {
  const sun = night ? `<path d="M30 12a14 14 0 1 0 12 20A16 16 0 0 1 30 12z" fill="#ffd66b"/>` : `<circle cx="24" cy="22" r="9" fill="#ffc940"/><g stroke="#ffc940" stroke-width="2.5" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = Math.PI * a / 180; return `<line x1="${24 + Math.cos(r) * 13}" y1="${22 + Math.sin(r) * 13}" x2="${24 + Math.cos(r) * 17}" y2="${22 + Math.sin(r) * 17}"/>`; }).join('')}</g>`;
  const cloud = (c = '#cfd6e3') => `<path d="M16 42h24a9 9 0 0 0 0-18 12 12 0 0 0-23 3 7.5 7.5 0 0 0-1 15z" fill="${c}"/>`;
  const drops = `<g stroke="#6cb6ff" stroke-width="2.4" stroke-linecap="round"><line x1="20" y1="45" x2="18" y2="51"/><line x1="28" y1="45" x2="26" y2="51"/><line x1="36" y1="45" x2="34" y2="51"/></g>`;
  const snow = `<g fill="#e8f3ff"><circle cx="20" cy="48" r="2"/><circle cx="28" cy="51" r="2"/><circle cx="36" cy="48" r="2"/></g>`;
  const bolt = `<path d="M30 42l-6 9h5l-3 7 9-11h-5l3-5z" fill="#ffd24a"/>`;
  let g;
  if (code === 0) g = sun;
  else if (code <= 2) g = sun + cloud();
  else if (code === 3) g = cloud('#b9c2d0');
  else if (code <= 48) g = `<g stroke="#b9c2d0" stroke-width="3" stroke-linecap="round"><line x1="10" y1="24" x2="46" y2="24"/><line x1="14" y1="32" x2="42" y2="32"/><line x1="10" y1="40" x2="46" y2="40"/></g>`;
  else if (code <= 67 || (code >= 80 && code <= 82)) g = cloud('#aeb8c8') + drops;
  else if (code <= 77 || code === 85 || code === 86) g = cloud('#c4ccd8') + snow;
  else g = cloud('#8f99aa') + bolt;
  return `<svg viewBox="0 0 56 56">${g}</svg>`;
}
function renderWeather() {
  const el = $('#p-weather'), w = S.data && S.data.weather;
  if (!w || !w.ok || w.configured === false) { el.innerHTML = `<h2>${esc(t('weather.title'))}</h2><div class="hint">${esc(t('weather.notConfigured'))}</div>`; return; }
  const h = new Date().getHours(), night = h < 6 || h >= 18;
  const wmo = (STR[P.lang] && STR[P.lang].wmo) || (STR.zh && STR.zh.wmo) || {};
  const hr = (w.hourly || []).slice(0, 12);
  const pick = hr.filter((_, i) => i % 3 === 0).slice(0, 4);
  let curve = '';
  if (hr.length > 1) {
    const v = hr.map(x => +x.temp), mn = Math.min(...v), mx = Math.max(...v), r = mx - mn || 1;
    curve = `<svg class="wx-curve" viewBox="0 0 100 26" preserveAspectRatio="none"><path d="${v.map((x, i) => (i ? 'L' : 'M') + (i / (v.length - 1) * 100).toFixed(1) + ' ' + (22 - (x - mn) / r * 18).toFixed(1)).join(' ')}" fill="none" stroke="rgb(var(--accent))" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
  }
  el.innerHTML = `<div class="wx-top">${wxIcon(+w.code, night)}<div><div class="wx-t">${Math.round(w.temp)}°</div></div>
      <div class="wx-d">${esc(w.city || '')}<br>${esc(wmo[w.code] || '')}<br>${Math.round(w.low)}° / ${Math.round(w.high)}°</div></div>
    ${curve}
    <div class="wx-h">${pick.map(x => { const d = new Date(x.t); return `<div><b>${Math.round(x.temp)}°</b>${pad(d.getHours())}:00${x.pop ? `<br>${x.pop}%` : ''}</div>`; }).join('')}</div>`;
}

/* ---------------- 番茄钟 ---------------- */
const F = store.get('focus', { mode: 'work', running: false, endAt: 0, left: P.focusmin * 60, day: '', done: 0 });
function focusTick() {
  const today = new Date().toDateString();
  if (F.day !== today) { F.day = today; F.done = 0; }
  if (F.running) {
    F.left = Math.max(0, Math.round((F.endAt - Date.now()) / 1000));
    if (F.left === 0) {
      F.running = false;
      if (F.mode === 'work') { F.done++; F.mode = 'break'; F.left = P.breakmin * 60; toast('🍅 ' + t('focus.break')); }
      else { F.mode = 'work'; F.left = P.focusmin * 60; toast(t('focus.work')); }
      store.set('focus', F);
    }
  }
}
function renderFocus() {
  const el = $('#p-focus');
  focusTick();
  const total = (F.mode === 'work' ? P.focusmin : P.breakmin) * 60;
  const frac = 1 - F.left / total, R = 40, C = 2 * Math.PI * R;
  const col = F.mode === 'work' ? 'rgb(var(--claude))' : 'rgb(var(--codex))';
  el.innerHTML = `<h2>${esc(t('focus.title'))}<span class="sp"></span><button class="lnk" data-act="focus-reset">${esc(t('focus.reset'))}</button></h2><div class="focus" data-act="focus-toggle">
    <svg viewBox="0 0 96 96" class="${F.running ? 'run' : ''}"><circle cx="48" cy="48" r="${R}" fill="none" stroke="rgba(var(--line),.09)" stroke-width="7"/>
      <circle cx="48" cy="48" r="${R}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(1)}" transform="rotate(-90 48 48)"/>
      <text x="48" y="54" text-anchor="middle" font-size="17" fill="currentColor" style="font-variant-numeric:tabular-nums">${pad(Math.floor(F.left / 60))}:${pad(F.left % 60)}</text></svg>
    <div><div class="ft2">${esc(F.mode === 'work' ? t('focus.work') : t('focus.break'))}</div>
      <div class="ft1b">${F.running ? '❚❚ ' + esc(t('focus.pause')) : '▶ ' + esc(F.left < total ? t('focus.resume') : t('focus.start'))}</div>
      <div class="ft3">${esc(t('focus.done', { n: F.done }))}<br><span style="color:rgb(var(--claude))">${'●'.repeat(Math.min(F.done, 8))}</span></div></div></div>`;
}

/* ---------------- 邮件 ---------------- */
function renderMail() {
  const el = $('#p-mail'), m = S.data && S.data.mail;
  if (!m || !m.ok || m.configured === false) {
    el.innerHTML = `<h2>${esc(t('mail.title'))}</h2><div class="hint">${esc(t('mail.notConfigured'))}<br>${esc(t('mail.configHint'))}<br><code>http://127.0.0.1:${P.port}/setup</code></div>`; return;
  }
  const msgs = m.messages || [];
  const head = `<h2>${esc(t('mail.title'))}<span class="postmark" title="${esc(m.unread ? t('mail.unread', { n: m.unread }) : t('mail.allRead'))}">${m.unread ? +m.unread : '✓'}<small>UNREAD</small></span><span class="sp"></span><span class="lnk">${esc(m.account || '')}</span></h2>`;
  if (!msgs.length) { el.innerHTML = head + `<div class="empty">${esc(t('mail.empty'))}</div>`; return; }
  el.innerHTML = head + `<div class="mails">${msgs.slice(0, 6).map(x => {
    const nm = x.from || x.fromAddr || '?', d = new Date(x.date);
    const tm = isNaN(d) ? '' : sameDay(d, new Date()) ? hm(d) : (d.getMonth() + 1) + '/' + d.getDate();
    return `<div class="ml ${x.unread ? 'unread' : ''}"><span class="av" style="background:hsl(${hash(x.fromAddr || nm) % 360} 45% 48%)">${esc([...nm.trim()][0] || '?').toUpperCase()}</span>
      <div class="bd"><div class="fr">${esc(nm)}</div><div class="sj">${x.hasAttachment ? '📎 ' : ''}${esc(x.subject || '')}</div><div class="sn">${esc(x.snippet || '')}</div></div>
      <div class="tm">${esc(tm)}${x.flagged ? '<div class="f">★</div>' : ''}${x.unread ? '<i class="u"></i>' : ''}</div></div>`;
  }).join('')}</div>`;
}

/* ---------------- 系统 ---------------- */
function ring(frac, label, val, color) {
  const R = 26, C = 2 * Math.PI * R; frac = Math.max(0, Math.min(1, frac || 0));
  return `<div class="ring"><svg viewBox="0 0 62 62"><circle cx="31" cy="31" r="${R}" fill="none" stroke="rgba(var(--line),.09)" stroke-width="5"/><circle cx="31" cy="31" r="${R}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(1)}" style="transition:stroke-dashoffset .8s"/></svg><div>${esc(val)}<small>${esc(label)}</small></div></div>`;
}
function renderSys() {
  const el = $('#p-sys'), s = S.data && S.data.system;
  if (!s || !s.ok) { el.innerHTML = `<h2>${esc(t('sys.title'))}</h2><div class="empty">—</div>`; return; }
  if (s.net && !S.seenSys.has(s)) { S.seenSys.add(s); S.netHist.push([s.net.down || 0, s.net.up || 0]); if (S.netHist.length > 40) S.netHist.shift(); }
  const memF = s.mem && s.mem.total ? s.mem.used / s.mem.total : 0;
  const cpuCol = s.cpu > 85 ? 'rgb(var(--bad))' : s.cpu > 60 ? 'rgb(var(--warn))' : 'rgb(var(--accent))';
  const disks = (s.disks || []).slice(0, 3).map(d => { const u = 1 - d.free / d.total; return `<div class="dk"><span>${esc(d.name)}</span><div class="bar"><i class="${u > .95 ? 'crit' : u > .85 ? 'hi' : ''}" style="width:${(u * 100).toFixed(0)}%"></i></div><span>${esc(bytes(d.free))}</span></div>`; }).join('');
  const h = S.netHist, mx = Math.max(1, ...h.flat());
  const path = i => h.length > 1 ? h.map((v, j) => (j ? 'L' : 'M') + (j / (h.length - 1) * 100).toFixed(1) + ' ' + (21 - v[i] / mx * 19).toFixed(1)).join(' ') : '';
  const up = s.uptime ? dur(s.uptime / 60) : '';
  const bat = s.battery ? `<span>${esc(t('sys.battery'))} ${s.battery.percent}%${s.battery.charging ? ' ⚡' : ''}</span>` : '';
  el.innerHTML = `<h2>${esc(t('sys.title'))}<span class="sp"></span><span class="lnk">${esc(s.host || '')}</span></h2>
    <div class="sys">${ring(s.cpu / 100, t('sys.cpu'), Math.round(s.cpu) + '%', cpuCol)}${ring(memF, t('sys.mem'), Math.round(memF * 100) + '%', 'rgb(var(--codex))')}
      <div class="sys-r">${disks}
        <div class="net"><span>↓<b>${esc(bytes(s.net && s.net.down))}/s</b></span><svg viewBox="0 0 100 22" preserveAspectRatio="none"><path d="${path(0)}" fill="none" stroke="rgb(var(--accent))" stroke-width="1.4" vector-effect="non-scaling-stroke"/><path d="${path(1)}" fill="none" stroke="rgb(var(--claude))" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg><span>↑<b>${esc(bytes(s.net && s.net.up))}/s</b></span></div>
      </div></div>
    <div class="sysft"><span>${esc(t('sys.uptime'))} ${esc(up)}</span>${bat}<span>${esc(s.cpuName ? s.cpuName.replace(/\(R\)|\(TM\)|CPU|Processor/gi, '').replace(/\s+/g, ' ').trim() : '')}</span></div>`;
}

/* ---------------- 文件 ---------------- */
function renderFiles() {
  const el = $('#p-files'), f = S.data && S.data.files;
  const dl = (f && f.downloads) || [], sh = (f && f.screenshots) || [];
  const ext = n => (String(n).split('.').pop() || '').slice(0, 4);
  el.innerHTML = `<h2>${esc(t('files.downloads'))}<span class="sp"></span></h2><div class="files">
    <div>${dl.length ? dl.slice(0, 5).map(x => `<div class="fl" data-act="open" data-id="${esc(x.id)}"><span class="ex">${esc(ext(x.name))}</span><span class="n">${esc(x.name)}</span><span class="s">${esc(bytes(x.size))} · ${esc(ago(x.modified))}</span></div>`).join('') : `<div class="empty">${esc(t('files.empty'))}</div>`}</div>
    <div><div class="sub">${esc(t('files.screenshots'))}</div><div class="shots">${sh.slice(0, 4).map(x => `<div class="shot ${x.thumb && S.live ? '' : 'ph'}" data-act="open" data-id="${esc(x.id)}" title="${esc(x.name)}" ${x.thumb && S.live ? `style="background-image:url('${esc(base() + x.thumb)}')"` : ''}></div>`).join('')}</div></div></div>`;
}

/* ---------------- 调度 ---------------- */
const RENDER = { calendar: renderCal, todo: renderTodo, office: renderOffice, agents: renderAgents, weather: renderWeather, mail: renderMail, system: renderSys, files: renderFiles };
function render(k) { if (RENDER[k] && P.show[k] !== false) try { RENDER[k](); } catch (e) { console.error(k, e); } }
function renderAll() {
  for (const k in RENDER) render(k);
  renderClock(); renderFocus();
}

/* ---------------- 交互 ---------------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act;
  if (act === 'reveal') { e.stopPropagation(); await post('/api/reveal/' + encodeURIComponent(el.dataset.id)); return; }
  if (act === 'open') { await post('/api/open/' + encodeURIComponent(el.dataset.id)); return; }
  if (act === 'todo-edit') { await post('/api/todo/edit'); return; }
  if (act === 'todo') {
    const line = +el.dataset.line;
    if (!S.live) { const it = S.data.todo.items.find(i => i.line === line); if (it) { it.done = !it.done; renderTodo(); } return; }
    const r = await post('/api/todo/toggle', { line }); if (r && r.items) { S.data.todo = r; renderTodo(); }
    return;
  }
  if (act === 'focus-toggle') {
    if (F.running) { F.running = false; F.left = Math.max(0, Math.round((F.endAt - Date.now()) / 1000)); }
    else { F.running = true; F.endAt = Date.now() + F.left * 1000; }
    store.set('focus', F); renderFocus(); return;
  }
  if (act === 'focus-reset') { Object.assign(F, { running: false, mode: 'work', left: P.focusmin * 60 }); store.set('focus', F); renderFocus(); }
});

let toastT = 0;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 6000);
}

/* 提醒：喝水 / 起身 / 护眼 / 午饭 / 下班 */
const remindState = store.get('remind', {});
function reminders() {
  if (!P.reminders) return;
  const now = new Date(), w = workInfo(now);
  if (!w.isWork || w.cur < w.ws || w.cur > w.we) return;
  const key = now.toDateString() + ' ' + now.getHours() + ':' + now.getMinutes();
  if (remindState.last === key) return;
  const m = Math.round(w.cur);
  let msg = null;
  if (w.ls != null && m === w.ls - 5) msg = t('remind.lunch');
  else if (m === w.we - 10) msg = t('remind.offwork');
  else if (!(w.ls != null && m >= w.ls && m < w.le)) {
    const since = m - w.ws;
    if (since > 0 && since % 60 === 0) msg = t('remind.water');
    else if (since > 0 && since % 60 === 30) msg = t('remind.stand');
    else if (since > 0 && since % 60 === 50) msg = t('remind.eyes');
  }
  if (msg) { remindState.last = key; store.set('remind', remindState); toast(msg); }
}

/* 本机服务下载链接：复制到剪贴板（WE 里 navigator.clipboard 不一定可用，退回 execCommand），浏览器里顺带打开 */
const DL_URL = 'https://github.com/zkx1234567/desktop-work-hud/releases/latest/download/DesktopWorkHUD-Service.zip';
const copyDownload = e => copyText(e, DL_URL);
/* 复制链接。注意：Wallpaper Engine 转发给壁纸的点击不算"用户手势"，Chromium 会同时拦下
   execCommand('copy') 和 navigator.clipboard —— 壁纸里复制必然失败。所以：
   ① 按钮本身是 <a target=_blank> 链接（新版 WE 可能直接交给系统浏览器打开）；
   ② 同一次点击里先同步尝试 execCommand，再试 clipboard API（不能先 await，否则手势过期）；
   ③ 都失败就提示手动输入卡片上一直显示的短地址 SHORT_URL。 */
const SHORT_URL = 'github.com/zkx1234567/desktop-work-hud';
function copyText(e, url) {
  e.stopPropagation();
  const okMsg = url === TUTORIAL_URL ? t('onb.tutCopied') : t('status.copied');
  let ok = false;
  const ta = document.createElement('textarea');
  ta.value = url; ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;user-select:text;-webkit-user-select:text';
  document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, url.length);
  try { ok = document.execCommand('copy'); } catch {}
  ta.remove();
  if (ok) { toast(okMsg); return; }
  const fail = () => toast(t('status.copyFail', { url: SHORT_URL }));
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(() => toast(okMsg), fail);
  else fail();
}

/* 底栏小贴士轮播 */
let tipI = Math.floor(Math.random() * 100);
function nextTip() {
  const tips = tl('tips'); if (!Array.isArray(tips) || !tips.length) return;
  const el = $('#tip'); el.style.opacity = 0;
  setTimeout(() => { el.textContent = '💡 ' + tips[tipI++ % tips.length]; el.style.opacity = 1; }, 600);
}

/* ---------------- 布局编辑：拖动面板之间的分隔线调整每个框 ----------------
   列宽 c1/c3（中列自适应），面板高度 h[id]（每列有一个"填充"面板吸收剩余空间），天气/专注左右比例 split */
const L = Object.assign({ h: {} }, store.get('layout', {}));
const FILL = { c1: 'p-cal', c2: 'p-agents', c3: 'p-mail' };
const ED = { on: false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function applyLayout() {
  $('#grid').style.gridTemplateColumns = `${L.c1 || 450}px minmax(300px,1fr) ${L.c3 || 430}px`;
  for (const col of document.querySelectorAll('#grid .col')) {
    const fill = FILL[[...col.classList].find(c => FILL[c])];
    for (const el of col.children) {
      if (!el.id || el.id === 'install') continue;
      const h = el.id !== fill && L.h[el.id];
      el.style.flex = h ? `0 0 ${h}px` : '';
      el.style.maxHeight = h ? 'none' : '';
    }
  }
  $('#p-row2').style.gridTemplateColumns = L.split ? `${L.split}fr ${1 - L.split}fr` : '';
}
const saveLayout = () => store.set('layout', L);
function placeHandles() {
  const lay = $('#lay'); lay.textContent = '';
  document.body.classList.toggle('editing', ED.on);
  $('#edbar').hidden = !ED.on;
  if (!ED.on) return;
  const s = +getComputedStyle(document.documentElement).getPropertyValue('--s') || 1;
  const sr = $('#stage').getBoundingClientRect();
  const R = el => { const r = el.getBoundingClientRect(); return { l: (r.left - sr.left) / s, t: (r.top - sr.top) / s, r: (r.right - sr.left) / s, b: (r.bottom - sr.top) / s, w: r.width / s, h: r.height / s }; };
  const vis = el => el.offsetParent !== null && !el.hidden;
  function handle(kind, x, y, w, h, onMove) {
    const d = document.createElement('div'); d.className = 'rz rz-' + kind;
    Object.assign(d.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    d.onpointerdown = e => {
      e.preventDefault(); e.stopPropagation(); d.setPointerCapture(e.pointerId); d.classList.add('on');
      const x0 = e.clientX, y0 = e.clientY, fin = onMove();
      d.onpointermove = ev => fin((ev.clientX - x0) / s, (ev.clientY - y0) / s);
      d.onpointerup = d.onpointercancel = () => { d.onpointermove = null; saveLayout(); placeHandles(); };
    };
    lay.appendChild(d);
  }
  const grid = R($('#grid'));
  // 每列：相邻面板之间的横向分隔线
  for (const col of document.querySelectorAll('#grid .col')) {
    const fill = FILL[[...col.classList].find(c => FILL[c])], cr = R(col);
    const items = [...col.children].filter(el => el.id && el.id !== 'install' && vis(el));
    for (let i = 0; i < items.length - 1; i++) {
      const A = items[i], B = items[i + 1], a = R(A), b = R(B);
      const tgt = A.id === fill ? B : A, sign = tgt === A ? 1 : -1;
      handle('h', cr.l, (a.b + b.t) / 2 - 10, cr.w, 20, () => {
        const h0 = R(tgt).h, max = cr.h - 120;
        return (dx, dy) => { L.h[tgt.id] = Math.round(clamp(h0 + sign * dy, 70, max)); applyLayout(); };
      });
    }
    // 每个面板角上显示尺寸
    for (const el of [...col.children].filter(el => el.id && vis(el))) {
      const r = R(el), tag = document.createElement('div'); tag.className = 'rz-size';
      tag.textContent = Math.round(r.w) + ' × ' + Math.round(r.h); tag.style.left = (r.r - 8) + 'px'; tag.style.top = (r.t + 6) + 'px';
      lay.appendChild(tag);
    }
  }
  // 列与列之间的竖向分隔线
  const [c1, c2, c3] = [...document.querySelectorAll('#grid .col')].map(R);
  handle('v', (c1.r + c2.l) / 2 - 10, grid.t, 20, grid.h, () => { const w0 = c1.w; return dx => { L.c1 = Math.round(clamp(w0 + dx, 300, 900)); applyLayout(); }; });
  handle('v', (c2.r + c3.l) / 2 - 10, grid.t, 20, grid.h, () => { const w0 = c3.w; return dx => { L.c3 = Math.round(clamp(w0 - dx, 300, 900)); applyLayout(); }; });
  // 天气 | 专注 左右比例
  const wt = $('#p-weather'), fo = $('#p-focus');
  if (vis(wt) && vis(fo)) {
    const a = R(wt), b = R(fo);
    handle('v', (a.r + b.l) / 2 - 10, a.t, 20, a.h, () => { const w0 = a.w, tot = a.w + b.w; return dx => { L.split = +clamp((w0 + dx) / tot, 0.25, 0.75).toFixed(3); applyLayout(); }; });
  }
}
function setEdit(on) {
  ED.on = on;
  $('#edbar').textContent = '';
  if (on) {
    const s = document.createElement('span'); s.textContent = t('layout.hint');
    const r = document.createElement('button'); r.textContent = t('layout.reset');
    r.onclick = () => { for (const k of Object.keys(L)) delete L[k]; L.h = {}; saveLayout(); applyLayout(); requestAnimationFrame(placeHandles); };
    const d = document.createElement('button'); d.className = 'pri'; d.textContent = t('layout.done'); d.onclick = () => setEdit(false);
    $('#edbar').append(s, r, d);
  }
  requestAnimationFrame(placeHandles);
}

/* ---------------- 外观 / 缩放 ---------------- */
function applyLook() {
  const root = document.documentElement, body = document.body;
  let th = P.theme;
  if (th === 'auto') { const h = new Date().getHours(); th = h >= 7 && h < 18 ? 'light' : 'dark'; }
  body.classList.toggle('theme-dark', th === 'dark');
  body.classList.toggle('theme-light', th === 'light');
  body.classList.toggle('glass', !!P.glass);
  body.classList.toggle('layout-wide', +P.reserve <= 28);
  $('#bg').classList.toggle('animbg', !!P.animbg);
  root.style.setProperty('--accent', P.accent);
  root.style.setProperty('--gk', (+P.panelopacity / .62).toFixed(3));
  root.style.setProperty('--bgdim', P.bgdim);
  root.style.setProperty('--reserve', Math.max(28, +P.reserve) + 'px');
  root.style.setProperty('--bot', clamp(+P.bottom || 0, 0, 300) + 'px');
  $('#editbtn').textContent = '⇲ ' + t('layout.edit');
  const bg = $('#bg'), img = $('#bg .bg-img');
  if (P.bgimage) { img.style.backgroundImage = `url("${P.bgimage}")`; bg.classList.add('has-img'); } else bg.classList.remove('has-img');
  body.classList.toggle('bgimg', !!P.bgimage);
  if (window.GlassBG) GlassBG.set({ light: th === 'light', accent: String(P.accent).split(',').map(x => +x / 255), flute: +P.flute || 66, fps: +P.bgfps || 30, instant: !applyLook.done });
  applyLook.done = true;
  document.querySelectorAll('[data-mod]').forEach(p => p.classList.toggle('hide', P.show[p.dataset.mod] === false));
  fit();
}
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080) * (+P.uiscale || 1);
  const st = $('#stage');
  document.documentElement.style.setProperty('--s', s);
  st.style.width = (innerWidth / s) + 'px';
  st.style.height = (innerHeight / s) + 'px';
  requestAnimationFrame(placeHandles);
}
addEventListener('resize', fit);

/* ---------------- Wallpaper Engine 属性 ---------------- */
const rgbProp = v => v.split(' ').map(x => Math.round(+x * 255)).join(',');
window.wallpaperPropertyListener = {
  applyUserProperties(p) {
    const v = k => p[k] && p[k].value;
    let reconnect = false, look = false;
    const map = { flute: 'flute', bgfps: 'bgfps', theme: 'theme', bgdim: 'bgdim', panelopacity: 'panelopacity', uiscale: 'uiscale', reserve: 'reserve', bottom: 'bottom', glass: 'glass', animbg: 'animbg',
      workstart: 'workstart', workend: 'workend', lunchstart: 'lunchstart', lunchend: 'lunchend', workdays: 'workdays', focusmin: 'focusmin', breakmin: 'breakmin', reminders: 'reminders' };
    for (const k in map) if (p[k]) { P[map[k]] = p[k].value; look = true; }
    if (p.accent) { P.accent = rgbProp(v('accent')); look = true; }
    if (p.bgimage) { P.bgimage = v('bgimage') ? 'file:///' + decodeURIComponent(v('bgimage')) : ''; look = true; }
    if (p.lang) { const before = P.lang; resolveLang(v('lang')); if (P.lang !== before) { setLang(P.lang); } }
    if (p.demo) { const was = P.demo; P.demo = !!v('demo'); reconnect = true; if (P.demo !== was && !P.demo) S.data = {}; }
    if (p.editlayout) setEdit(!!v('editlayout'));
    if (p.port) { P.port = parseInt(v('port'), 10) || 8996; reconnect = true; }
    for (const k in P.show) if (p['show_' + k]) { P.show[k] = !!p['show_' + k].value; look = true; }
    notePropsFromWE(p);
    if (p.focusmin && !F.running && F.mode === 'work') F.left = P.focusmin * 60;
    if (SET.open) renderSettings();
    if (look) { applyLook(); renderAll(); }
    if (reconnect) connect();
  },
};

/* ---------------- 设置面板（左上角 ⚙） ----------------
   本地偏好 prefs 覆盖 WE 属性；在 WE 属性里改了同一项，就丢掉这一项的本地覆盖（与语言切换同一规则）。
   WE 不把键盘输入转给壁纸，所以时间/数字都用 −/+ 步进按钮，不用输入框。 */
const MODS = ['calendar', 'todo', 'office', 'agents', 'mail', 'weather', 'focus', 'system', 'files'];
const PREF_KEYS = new Set(['theme', 'accent', 'bgdim', 'panelopacity', 'glass', 'uiscale', 'reserve', 'bottom', 'workstart', 'workend', 'lunchstart', 'lunchend', 'workdays', 'focusmin', 'breakmin', 'reminders', 'demo', ...MODS.map(m => 'show.' + m)]);
const prefs = store.get('prefs', {});
const propSeen = store.get('propSeen', {});
const getP = k => (k.startsWith('show.') ? P.show[k.slice(5)] !== false : P[k]);
function putP(k, v) { if (k.startsWith('show.')) P.show[k.slice(5)] = !!v; else P[k] = v; }
const BASE = {};                                      // 没有本地覆盖时的取值（默认值或 WE 属性）
for (const k of PREF_KEYS) BASE[k] = getP(k);
function applyPrefs() { for (const k in prefs) if (PREF_KEYS.has(k)) putP(k, prefs[k]); }
/* WE 属性到达后调用：记录基准值；某项属性值和上次见到的不同 → 用户在 WE 里改了它 → 去掉本地覆盖 */
function notePropsFromWE(p) {
  let dropped = false;
  for (const wk in p) {
    const k = wk.startsWith('show_') ? 'show.' + wk.slice(5) : wk;
    if (!PREF_KEYS.has(k)) continue;
    const val = getP(k), sig = JSON.stringify(val);
    BASE[k] = val;
    if (propSeen[k] !== undefined && propSeen[k] !== sig && k in prefs) { delete prefs[k]; dropped = true; }
    propSeen[k] = sig;
  }
  store.set('propSeen', propSeen);
  if (dropped) store.set('prefs', prefs);
  applyPrefs();
}
function setPref(k, v) {
  if (JSON.stringify(v) === JSON.stringify(BASE[k])) delete prefs[k]; else prefs[k] = v;
  store.set('prefs', prefs);
  putP(k, v);
  if (k === 'demo') { S.live = false; S.data = v ? demoSnapshot() : {}; renderAll(); setConn(); connect(); }
  if ((k === 'focusmin' || k === 'breakmin') && !F.running) { F.left = (F.mode === 'work' ? P.focusmin : P.breakmin) * 60; store.set('focus', F); }
  applyLook(); renderAll();
}
const ACCENTS = ['122,162,255', '94,196,170', '255,150,90', '236,112,146', '168,132,255', '232,186,72'];
const SET = { open: false, tab: store.get('setTab', 'layout') };
const stepTime = (s, d) => { const m = ((toMin(s) ?? 540) + d + 1440) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
function settingsHTML() {
  const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-k="${k}" data-v='${JSON.stringify(v)}' class="${JSON.stringify(getP(k)) === JSON.stringify(v) || String(getP(k)) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
  const tog = k => `<button class="tog ${getP(k) ? 'on' : ''}" data-tog="${k}" role="switch" aria-checked="${!!getP(k)}"><i></i></button>`;
  const rng = (k, min, max, step, fmt) => `<div class="rng"><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${getP(k)}"><output data-o="${k}">${fmt(+getP(k))}</output></div>`;
  const stp = (k, d, fmt = v => v) => `<div class="stp"><button data-stp="${k}" data-d="${-d}">−</button><output>${esc(fmt(getP(k)))}</output><button data-stp="${k}" data-d="${d}">+</button></div>`;
  const row = (label, ctl, hint) => `<div class="srow"><div class="sl">${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</div>${ctl}</div>`;
  const px = v => Math.round(v) + ' px', pct = v => Math.round(v * 100) + '%';
  const tabs = ['layout', 'look', 'panels', 'work', 'data'];
  let body = '';
  if (SET.tab === 'layout') body =
    `<button class="sbig" data-sact="edit"><b>⇲ ${esc(t('set.resize'))}</b><small>${esc(t('set.resizeDesc'))}</small></button>` +
    row(t('set.uiscale'), rng('uiscale', 0.7, 1.3, 0.05, pct)) +
    row(t('set.reserve'), rng('reserve', 28, 600, 2, px), t('set.reserveDesc')) +
    row(t('set.bottom'), rng('bottom', 0, 200, 2, px), t('set.bottomDesc')) +
    `<div class="sfoot"><button class="sghost" data-sact="resetLayout">${esc(t('set.resetLayout'))}</button></div>`;
  if (SET.tab === 'look') body =
    row(t('set.theme'), seg('theme', [['auto', t('set.themeAuto')], ['light', t('set.themeLight')], ['dark', t('set.themeDark')]])) +
    row(t('set.lang'), `<div class="seg">${[['zh', '中文'], ['en', 'English']].map(([v, l]) => `<button data-lang="${v}" class="${P.lang === v ? 'on' : ''}">${l}</button>`).join('')}</div>`) +
    row(t('set.accent'), `<div class="sw">${ACCENTS.map(c => `<button data-k="accent" data-v='"${c}"' class="${P.accent === c ? 'on' : ''}" style="--c:${c}"></button>`).join('')}</div>`) +
    row(t('set.panelopacity'), rng('panelopacity', 0.2, 1, 0.02, pct)) +
    row(t('set.bgdim'), rng('bgdim', 0, 0.9, 0.05, pct)) +
    row(t('set.glass'), tog('glass'), t('set.glassDesc'));
  if (SET.tab === 'panels') body = `<p class="snote">${esc(t('set.panelsDesc'))}</p><div class="sgrid">` +
    MODS.map(m => `<div class="srow">${`<div class="sl">${esc(t('set.mod.' + m))}</div>`}${tog('show.' + m)}</div>`).join('') + '</div>';
  if (SET.tab === 'work') body =
    row(t('set.workstart'), stp('workstart', 15)) + row(t('set.workend'), stp('workend', 15)) +
    row(t('set.lunchstart'), stp('lunchstart', 15)) + row(t('set.lunchend'), stp('lunchend', 15)) +
    row(t('set.workdays'), seg('workdays', [[5, t('set.wd5')], [6, t('set.wd6')]])) +
    row(t('set.focusmin'), stp('focusmin', 5, v => t('set.min', { n: v }))) + row(t('set.breakmin'), stp('breakmin', 1, v => t('set.min', { n: v }))) +
    row(t('set.reminders'), tog('reminders'), t('set.remindersDesc'));
  if (SET.tab === 'data') {
    const url = `http://127.0.0.1:${P.port}/setup`;
    body = `<div class="sstat"><span class="dot ${S.live ? 'ok' : P.demo ? 'demo' : 'off'}"></span>${esc(S.live ? t('set.svcOn', { port: P.port }) : P.demo ? t('status.demo') : t('set.svcOff', { port: P.port }))}</div>` +
      `<a class="sbig" href="${url}" target="_blank" rel="noopener"><b>✉ ${esc(t('set.svcPage'))}</b><small>${esc(t('set.svcPageDesc'))} <code>${url}</code></small></a>` +
      row(t('set.demo'), tog('demo'), t('set.demoDesc')) +
      `<p class="snote">${esc(t('set.portNote'))}</p>`;
  }
  return `<div class="shd"><b>⚙ ${esc(t('set.title'))}</b><button class="sx" data-sact="close" aria-label="close">✕</button></div>
    <div class="stabs">${tabs.map(x => `<button data-tab="${x}" class="${SET.tab === x ? 'on' : ''}">${esc(t('set.tab.' + x))}</button>`).join('')}</div>
    <div class="sbody">${body}</div>
    <div class="sbot"><span>${esc(t('set.savedNote'))}</span><button class="sghost" data-sact="resetAll">${esc(t('set.resetAll'))}</button></div>`;
}
function renderSettings() {
  $('#setbtn').classList.toggle('on', SET.open);
  $('#setbtn').title = t('set.title');
  $('#setbtn .lbl').textContent = t('set.title');
  const sp = $('#setpanel'); sp.hidden = !SET.open;
  if (SET.open) sp.innerHTML = settingsHTML();
}
function openSettings(on) { SET.open = on; renderSettings(); }
$('#setbtn').onclick = e => { e.stopPropagation(); openSettings(!SET.open); };
$('#setpanel').addEventListener('click', e => {
  e.stopPropagation();
  const b = e.target.closest('button,a'); if (!b) return;
  if (b.dataset.tab) { SET.tab = b.dataset.tab; store.set('setTab', SET.tab); }
  else if (b.dataset.lang) setLang(b.dataset.lang, true);
  else if (b.dataset.tog) setPref(b.dataset.tog, !getP(b.dataset.tog));
  else if (b.dataset.k && b.dataset.v) setPref(b.dataset.k, JSON.parse(b.dataset.v));
  else if (b.dataset.stp) {
    const k = b.dataset.stp, d = +b.dataset.d;
    if (k === 'focusmin') setPref(k, clamp(+P.focusmin + d, 5, 90));
    else if (k === 'breakmin') setPref(k, clamp(+P.breakmin + d, 1, 30));
    else setPref(k, stepTime(getP(k), d));
  } else if (b.dataset.sact === 'close') { openSettings(false); return; }
  else if (b.dataset.sact === 'edit') { openSettings(false); setEdit(true); return; }
  else if (b.dataset.sact === 'resetLayout') { for (const k of Object.keys(L)) delete L[k]; L.h = {}; saveLayout(); applyLayout(); toast(t('set.layoutReset')); }
  else if (b.dataset.sact === 'resetAll') {
    const wasDemo = P.demo;
    for (const k of Object.keys(prefs)) { putP(k, BASE[k]); delete prefs[k]; }
    store.set('prefs', prefs);
    if (P.demo !== wasDemo) setPref('demo', P.demo);
    applyLook(); renderAll(); toast(t('set.resetDone'));
  } else return;                                     // 普通链接：交给浏览器
  renderSettings();
});
$('#setpanel').addEventListener('input', e => {
  const r = e.target; if (!r.dataset || !r.dataset.k) return;
  setPref(r.dataset.k, +r.value);
  const o = $(`output[data-o="${r.dataset.k}"]`, $('#setpanel'));
  if (o) o.textContent = r.dataset.k === 'reserve' || r.dataset.k === 'bottom' ? Math.round(r.value) + ' px' : Math.round(r.value * 100) + '%';
});
$('#setpanel').addEventListener('pointerdown', e => e.stopPropagation());
document.addEventListener('pointerdown', e => { if (SET.open && !e.target.closest('#setpanel,#setbtn')) openSettings(false); });

/* ---------------- 启动 ---------------- */
applyPrefs();
if (qs.has('demo')) P.demo = true;
if (qs.has('edit')) setTimeout(() => setEdit(true), 300);
/* 语言：WE 属性 auto/zh/en + 右上角切换按钮。按钮的选择记在本地；属性一旦改动就以属性为准 */
const sysLang = () => (/^zh/i.test(navigator.language || '') ? 'zh' : 'en');
function resolveLang(prop) {
  if (prop != null && prop !== store.get('langProp', 'auto')) { store.set('langProp', prop); store.set('lang', null); }
  const pick = store.get('lang', null), pp = store.get('langProp', 'auto');
  P.lang = pick || (pp === 'zh' || pp === 'en' ? pp : sysLang());
}
function setLang(l, fromClick) {
  if (fromClick) store.set('lang', l);
  P.lang = l;
  document.documentElement.lang = l === 'zh' ? 'zh-CN' : 'en';
  document.querySelectorAll('#langsw button').forEach(b => b.classList.toggle('on', b.dataset.l === l));
  if (P.demo && !S.live) S.data = demoSnapshot();
  applyLook(); renderAll(); setConn(); nextTip();
  if (ED.on) setEdit(true);
  renderSettings();
}
document.querySelectorAll('#langsw button').forEach(b => b.onclick = e => { e.stopPropagation(); setLang(b.dataset.l, true); });
resolveLang(null);
if (qs.has('lang')) P.lang = qs.get('lang');
document.documentElement.lang = P.lang === 'zh' ? 'zh-CN' : 'en';
document.querySelectorAll('#langsw button').forEach(b => b.classList.toggle('on', b.dataset.l === P.lang));
if (qs.has('theme')) P.theme = qs.get('theme');
if (qs.has('reserve')) P.reserve = +qs.get('reserve');
if (qs.has('bottom')) P.bottom = +qs.get('bottom');
if (qs.has('port')) P.port = +qs.get('port') || 8996;
$('#editbtn').onclick = () => setEdit(!ED.on);
applyLayout();
applyLook();
S.data = P.demo ? demoSnapshot() : {};
renderAll(); setConn();
if (qs.has('settings')) { SET.tab = qs.get('settings') || SET.tab; SET.open = true; }
renderSettings();
connect();
setInterval(() => { renderClock(); if (F.running) renderFocus(); }, 1000);
setInterval(() => { renderCal(); renderAgents(); renderOffice(); reminders(); }, 30000);
setInterval(() => { if (P.theme === 'auto') applyLook(); }, 60000);
nextTip(); setInterval(nextTip, 45000);
})();
