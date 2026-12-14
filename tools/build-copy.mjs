// copy/*.json（agy 写的文案与演示数据）→ web/strings.js、web/demo-data.js
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const rd = f => JSON.parse(fs.readFileSync(path.join(root, 'copy', f), 'utf8'));
const strings = rd('strings.json');
const demo = rd('demo-data.json');
// 校验两种语言键一致
const zk = Object.keys(strings.zh), ek = new Set(Object.keys(strings.en));
const miss = zk.filter(k => !ek.has(k));
if (miss.length) console.warn('en 缺少键:', miss.join(', '));
fs.writeFileSync(path.join(root, 'web/strings.js'), '// 由 tools/build-copy.mjs 从 copy/strings.json 生成，勿手改\nwindow.DESK_STRINGS = ' + JSON.stringify(strings) + ';\n');
const enFile = path.join(root, 'copy', 'demo-data.en.json');
const demoEn = fs.existsSync(enFile) ? rd('demo-data.en.json') : null;
fs.writeFileSync(path.join(root, 'web/demo-data.js'), '// 由 tools/build-copy.mjs 从 copy/demo-data(.en).json 生成，勿手改\nwindow.DESK_DEMO = ' + JSON.stringify(demo) + ';\nwindow.DESK_DEMO_EN = ' + JSON.stringify(demoEn) + ';\n');
if (!demoEn) console.warn('没有 copy/demo-data.en.json，英文界面将用中文演示数据');
console.log('ok', zk.length, 'keys;', Object.keys(demo).join(','));
