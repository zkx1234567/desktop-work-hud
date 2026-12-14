// 打包本机服务安装包：dist/DesktopWorkHUD-Service/ + dist/DesktopWorkHUD-Service.zip
// 只放运行需要的文件，绝不带 config.local.json / data/（个人设置与待办）。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const out = path.join(root, 'dist', 'DesktopWorkHUD-Service');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'server'), { recursive: true });
for (const f of ['setup.cmd', 'setup.ps1', 'uninstall.cmd', 'uninstall.ps1', 'README.txt'])
  fs.copyFileSync(path.join(root, 'installer', f), path.join(out, f));
const S = path.join(root, 'server'), D = path.join(out, 'server');
for (const f of ['server.mjs', 'config.json', 'config.local.example.json', 'agenda.example.json'])
  fs.copyFileSync(path.join(S, f), path.join(D, f));
for (const dir of ['lib', 'setup']) fs.cpSync(path.join(S, dir), path.join(D, dir), { recursive: true });
const zip = path.join(root, 'dist', 'DesktopWorkHUD-Service.zip');
fs.rmSync(zip, { force: true });
execFileSync('powershell.exe', ['-NoProfile', '-Command',
  `Compress-Archive -Path '${out}' -DestinationPath '${zip}'`], { stdio: 'inherit' });
const n = fs.readdirSync(out, { recursive: true }).length;
console.log(`dist/DesktopWorkHUD-Service: ${n} entries, zip ${(fs.statSync(zip).size / 1024).toFixed(0)} KB`);
